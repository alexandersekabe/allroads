import { useState } from 'react'
import AreaPicker from './AreaPicker.jsx'
import { get, post } from './api.js'
import { getSession } from './session.js'

const OPTIONS = [
  { type: 'taxi', icon: '🚐', name: 'Minibus taxi', desc: 'Shared minibus trips between towns and townships.' },
  { type: 'maxi_taxi', icon: '🚌', name: 'Maxi taxi', desc: 'Larger taxis on longer routes with set departures.' },
  { type: 'bus', icon: '🚍', name: 'Bus', desc: 'Scheduled buses with fixed timetables.' },
]
const BAKKIE = { type: 'bakkie', icon: '🛻', name: 'Bakkie / Haulage' }
const NAME = { ...Object.fromEntries(OPTIONS.map((o) => [o.type, o.name])), bakkie: BAKKIE.name }

const fmtTime = (s) =>
  new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function useContact() {
  const user = getSession()?.user
  return useState({ name: user?.full_name || '', phone: user?.phone_number || '' })
}

function Contact({ contact, setContact }) {
  return (
    <>
      <label>Your name
        <input value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} required />
      </label>
      <label>Phone / WhatsApp number
        <input type="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} placeholder="e.g. 082 123 4567" required />
      </label>
    </>
  )
}

function BookTrip({ trip, seats: initialSeats, onBack, bakkie }) {
  const [contact, setContact] = useContact()
  const [seats, setSeats] = useState(initialSeats)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await post('/bookings', { trip_id: trip.id, name: contact.name, phone: contact.phone, seats: bakkie ? 1 : Number(seats), message })
      setSent(true)
    } catch (err) { setError(err.message); setBusy(false) }
  }

  if (sent) {
    return (
      <div className="card ride-done">
        <div>
          <h3>Request sent ✅</h3>
          <p>
            {trip.driver_name} has been notified in the app and on WhatsApp. You will get a WhatsApp message on {contact.phone} as soon
            as they confirm your seat.
          </p>
          <p style={{ marginTop: 12 }}><a href="#/ride" className="btn btn-sm">Book another trip</a></p>
        </div>
      </div>
    )
  }

  return (
    <form className="auth-form ride-form" onSubmit={submit}>
      <button type="button" className="link-back" onClick={onBack}>← Back to results</button>
      <div className="card trip">
        <div className="trip-main">
          <h3>{trip.origin_name} → {trip.destination_name}</h3>
          <p>{fmtTime(trip.departure_time)} · {NAME[trip.vehicle_type] || trip.vehicle_type} · By {trip.driver_name}</p>
        </div>
        <div className="price">{trip.currency_symbol} {trip.price.toLocaleString()}</div>
      </div>
      <Contact contact={contact} setContact={setContact} />
      {!bakkie && (
        <label>Seats
          <input type="number" min="1" max={trip.seats_available ?? 50} value={seats} onChange={(e) => setSeats(e.target.value)} required />
        </label>
      )}
      <label>{bakkie ? 'What are you moving? (optional)' : 'Message to the driver (optional)'}
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} placeholder={bakkie ? 'Furniture, building material…' : 'Pick-up point, luggage…'} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send booking request'}</button>
    </form>
  )
}

function MakeRequest({ type, origin, destination, date, seats: initialSeats }) {
  const bakkie = type === 'bakkie'
  const [contact, setContact] = useContact()
  const [seats, setSeats] = useState(initialSeats)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await post('/ride-requests', {
        vehicle_type: type, origin_area_id: origin.id, destination_area_id: destination.id, travel_date: date || undefined,
        seats: bakkie ? 1 : Number(seats), name: contact.name, phone: contact.phone, notes,
      })
      setSent(true)
    } catch (err) { setError(err.message); setBusy(false) }
  }

  if (sent) {
    return (
      <div className="card ride-done">
        <div>
          <h3>Request sent — we're on it ⏳</h3>
          <p>
            Drivers on {origin.name} → {destination.name} have been notified. Please wait for a response: we will message you on
            WhatsApp ({contact.phone}) when a driver can take you.
          </p>
          <p style={{ marginTop: 12 }}><a href="#/ride" className="btn btn-sm">Start a new search</a></p>
        </div>
      </div>
    )
  }

  return (
    <form className="auth-form ride-form" onSubmit={submit}>
      <div className="tip">
        <strong>{bakkie ? 'No bakkies listed for this route yet.' : 'No trips found for this route yet.'}</strong> Please make a request and {bakkie ? 'bakkie owners' : 'drivers'} will respond to you directly.
      </div>
      <Contact contact={contact} setContact={setContact} />
      {!bakkie && (
        <label>Seats
          <input type="number" min="1" max="50" value={seats} onChange={(e) => setSeats(e.target.value)} required />
        </label>
      )}
      <label>{bakkie ? 'What are you moving? (optional)' : 'Anything else? (optional)'}
        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={200} placeholder={bakkie ? 'Furniture, building material…' : 'Preferred time, luggage…'} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : bakkie ? 'Request a bakkie' : 'Request a ride'}</button>
    </form>
  )
}

// fixedType='bakkie' skips the ride-type step and words the page for moving a load.
export default function RidePage({ fixedType }) {
  const bakkie = fixedType === 'bakkie'
  const [type, setType] = useState(bakkie ? BAKKIE : null)
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [date, setDate] = useState('')
  const [seats, setSeats] = useState('1')
  const [results, setResults] = useState(null)
  const [searched, setSearched] = useState(null)
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const search = async (e) => {
    e.preventDefault()
    if (!origin || !destination) { setError('Please choose both a From and a To area from the list.'); return }
    setLoading(true)
    setError('')
    setSelected(null)
    try {
      const p = new URLSearchParams({ origin_area_id: origin.id, destination_area_id: destination.id, vehicle_type: type.type })
      if (date) p.set('date', date)
      const rows = await get(`/published-trips?${p}`)
      setResults(bakkie ? rows : rows.filter((t) => t.seats_available === null || t.seats_available >= Number(seats)))
      setSearched({ origin, destination, date, seats })
    } catch (err) { setError(err.message) }
    setLoading(false)
  }

  if (!type) {
    return (
      <main className="container section">
        <p className="section-kicker">STEP 1</p>
        <h1 className="page-title">Choose a ride</h1>
        <p className="page-sub">What would you like to travel in?</p>
        <div className="grid three">
          {OPTIONS.map((o) => (
            <button key={o.type} type="button" className="card area ride-option" onClick={() => setType(o)}>
              <span className="icon">{o.icon}</span>
              <div><h3>{o.name}</h3><p>{o.desc}</p></div>
            </button>
          ))}
        </div>
      </main>
    )
  }

  return (
    <main className="container section">
      <p className="section-kicker">{bakkie ? 'FIND A BAKKIE' : 'STEP 2'}</p>
      <h1 className="page-title">{type.icon} {type.name}</h1>
      {!bakkie && <button type="button" className="link-back" onClick={() => { setType(null); setResults(null); setSelected(null) }}>← Change ride type</button>}

      <form className="trip-form" onSubmit={search}>
        <AreaPicker label="From" value={origin} onChange={setOrigin} />
        <AreaPicker label="To" value={destination} onChange={setDestination} />
        <label><span>Date</span><input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></label>
        {!bakkie && <label><span>Seats</span><input type="number" min="1" max="50" value={seats} onChange={(e) => setSeats(e.target.value)} /></label>}
        <div className="trip-actions"><button type="submit" className="btn btn-sm">Search</button></div>
      </form>
      {error && <p className="error">{error}</p>}
      {loading && <p>Searching…</p>}

      {!loading && searched && !selected && (results.length === 0
        ? <MakeRequest type={type.type} origin={searched.origin} destination={searched.destination} date={searched.date} seats={searched.seats} />
        : (
          <>
            <p className="muted">{results.length} {bakkie ? 'bakkie' : 'trip'}{results.length === 1 ? '' : 's'} found. Choose one to book.</p>
            <div className="trip-list">
              {results.map((t) => (
                <button key={t.id} type="button" className="card trip ride-result" onClick={() => setSelected(t)}>
                  <div className="trip-main">
                    <h3>{t.origin_name} → {t.destination_name}</h3>
                    <p>{fmtTime(t.departure_time)}{t.vehicle_make ? ` · ${t.vehicle_make}` : ''}</p>
                    <p>By {t.driver_name}{t.seats_available != null ? ` · ${t.seats_available} seats left` : ''}</p>
                    {t.notes && <p className="muted">{t.notes}</p>}
                  </div>
                  <div className="price">{t.currency_symbol} {t.price.toLocaleString()}</div>
                </button>
              ))}
            </div>
          </>
        ))}
      {selected && <BookTrip trip={selected} seats={searched.seats} bakkie={bakkie} onBack={() => setSelected(null)} />}
    </main>
  )
}
