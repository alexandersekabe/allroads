import { useEffect, useMemo, useState } from 'react'
import AreaPicker from './AreaPicker.jsx'
import RegisterVehicle from './RegisterVehicle.jsx'
import { VEHICLES } from '@allroads/shared'
import { authed } from './session.js'

const pad = (n) => String(n).padStart(2, '0')
const fmt = (s) => new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fmtDate = (s) => new Date(s).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })

function PublishForm({ vehicle, onPublished }) {
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [vehicleType, setVehicleType] = useState(vehicle?.type || 'taxi')
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + i)
    return d
  }), [])
  const [dayIdx, setDayIdx] = useState(0)
  const [slot, setSlot] = useState('')
  const [price, setPrice] = useState('')
  const [seats, setSeats] = useState(vehicle?.capacity ? String(vehicle.capacity) : '')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  const slots = useMemo(() => {
    const out = []
    const now = new Date()
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 30]) {
        const d = new Date(days[dayIdx])
        d.setHours(h, m)
        if (d > now) out.push(d)
      }
    }
    return out
  }, [days, dayIdx])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setOk(false)
    if (!origin || !destination) return setError('Pick both towns from the list.')
    if (!slot) return setError('Pick a day and time.')
    setBusy(true)
    try {
      await authed('POST', '/published-trips', {
        vehicle_type: vehicleType,
        origin_area_id: origin.id,
        destination_area_id: destination.id,
        departure_time: new Date(Number(slot)).toISOString(),
        price: Number(price),
        seats_available: seats ? Number(seats) : null,
        notes: notes.trim() || null,
      })
      setOk(true)
      setSlot('')
      setPrice('')
      setNotes('')
      onPublished()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth-form publish" onSubmit={submit}>
      <div className="two">
        <AreaPicker label="From" country="ZA" value={origin} onChange={setOrigin} />
        <AreaPicker label="To" country="ZA" value={destination} onChange={setDestination} />
      </div>
      <label>Day
        <select value={dayIdx} onChange={(e) => { setDayIdx(Number(e.target.value)); setSlot('') }}>
          {days.map((d, i) => (
            <option key={i} value={i}>
              {i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
            </option>
          ))}
        </select>
      </label>
      <div>
        <strong className="lbl">Time</strong>
        <div className="chips">
          {slots.map((d) => (
            <button type="button" key={d.getTime()} className={`chip${slot === String(d.getTime()) ? ' on' : ''}`} onClick={() => setSlot(String(d.getTime()))}>
              {pad(d.getHours())}:{pad(d.getMinutes())}
            </button>
          ))}
          {slots.length === 0 && <span className="muted">No more slots today, pick another day.</span>}
        </div>
      </div>
      <div className="two">
        <label>Service
          <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
            {VEHICLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>Price (R)
          <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </label>
        <label>Seats available
          <input type="number" min="1" value={seats} onChange={(e) => setSeats(e.target.value)} />
        </label>
      </div>
      <label>Notes (optional)
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pick-up point, luggage rules…" />
      </label>
      {error && <p className="error">{error}</p>}
      {ok && <p className="success">Trip published.</p>}
      <button className="btn" disabled={busy}>{busy ? 'Publishing…' : 'Publish trip'}</button>
    </form>
  )
}

export default function DriverPage() {
  const [state, setState] = useState('loading') // loading | enroll | ready | error
  const [profile, setProfile] = useState(null)
  const [trips, setTrips] = useState([])
  const [error, setError] = useState('')

  const loadTrips = () => authed('GET', '/published-trips/mine').then(setTrips).catch((e) => setError(e.message))

  const load = async () => {
    setState('loading')
    try {
      setProfile(await authed('GET', '/drivers/me'))
      setState('ready')
      loadTrips()
    } catch (e) {
      if (e.status === 403) setState('enroll')
      else { setError(e.message); setState('error') }
    }
  }

  useEffect(() => { load() }, [])

  const [completing, setCompleting] = useState(null)
  const [pax, setPax] = useState('')
  const [km, setKm] = useState('')

  const complete = async () => {
    try {
      await authed('POST', `/published-trips/${completing}/complete`, { passengers: Number(pax), distance_km: km.trim() })
      setCompleting(null); setPax(''); setKm('')
      loadTrips()
    } catch (e) { setError(e.message) }
  }

  const cancel = async (id) => {
    if (!window.confirm('Cancel this trip?')) return
    try { await authed('DELETE', `/published-trips/${id}`); loadTrips() } catch (e) { setError(e.message) }
  }

  if (state === 'loading') return <div className="container section"><p>Loading…</p></div>
  if (state === 'error') return <div className="container section"><p className="error">{error}</p></div>

  const sub = profile?.subscription

  return (
    <div className="container section">
      <h1 className="page-title">Driver dashboard</h1>

      {state === 'enroll' ? <div className="auth"><RegisterVehicle kind="driver" onDone={load} /></div> : (
        <div className="driver-dash">
          <div className="card driver-status">
            <strong>{sub?.active ? '✅ Membership active' : '⚠️ Membership inactive'}</strong>
            {sub && <span className="muted">{sub.payment_interval} · until {fmtDate(sub.end_date)}</span>}
            {profile.vehicle && <span className="muted">🚐 {profile.vehicle.make} · {profile.vehicle.license_plate}</span>}
          </div>

          {sub?.active
            ? <><h2>Publish a trip</h2><div className="card"><PublishForm vehicle={profile.vehicle} onPublished={loadTrips} /></div></>
            : <p className="error">Your membership has expired, so you can't publish trips until it is renewed.</p>}

          <h2 style={{ marginTop: 32 }}>My trips</h2>
          {error && <p className="error">{error}</p>}
          {trips.length === 0 && <p className="muted">You haven't published any trips yet.</p>}
          <div className="trip-list">
            {trips.map((t) => (
              <div key={t.id} className="card trip">
                <div className="trip-main">
                  <h3>{t.origin_name} → {t.destination_name}</h3>
                  <p>{fmt(t.departure_time)} · {t.vehicle_type}{t.seats_available != null ? ` · ${t.seats_available} seats` : ''}</p>
                  <span className={`badge status-${t.status}`}>{t.status}</span>
                </div>
                <div className="price">{t.currency_symbol} {t.price.toLocaleString()}</div>
                {t.status === 'scheduled' && new Date(t.departure_time) <= new Date() &&
                  completing !== t.id && <button type="button" className="btn btn-sm" onClick={() => setCompleting(t.id)}>Mark completed</button>}
                {completing === t.id && (
                  <div className="complete-form">
                    <label>Passengers carried<input type="number" min="0" value={pax} onChange={(e) => setPax(e.target.value)} autoFocus /></label>
                    <label>Kilometres (optional)<input type="number" min="0" value={km} onChange={(e) => setKm(e.target.value)} /></label>
                    <button type="button" className="btn btn-sm" onClick={complete}>Save</button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCompleting(null)}>Cancel</button>
                  </div>
                )}
                {t.status === 'scheduled' && new Date(t.departure_time) > new Date() &&
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => cancel(t.id)}>Cancel</button>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
