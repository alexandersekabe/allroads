import { useEffect, useState } from 'react'
import client from './session.js'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

async function call(method, path, body) {
  const token = client.getSession()?.accessToken
  const res = await fetch(`${API}/courier${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

const money = (n) => `R ${Number(n).toLocaleString('en-ZA', { minimumFractionDigits: 0 })}`
const when = (s) => new Date(s).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function useOptions() {
  const [options, setOptions] = useState(null)
  useEffect(() => { call('GET', '/options').then(setOptions).catch(() => setOptions({ towns: [], services: [], statuses: [] })) }, [])
  return options
}

export function Send({ session, openAuth }) {
  const options = useOptions()
  const user = session?.user
  const [f, setF] = useState({
    origin_town: '', destination_town: '', service: 'next_day', weight_kg: '1',
    pickup_address: '', delivery_address: '', description: '',
    sender_name: user?.full_name || '', sender_phone: user?.phone_number || '', recipient_name: '', recipient_phone: '',
  })
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [booked, setBooked] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (!f.origin_town || !f.destination_town || !(Number(f.weight_kg) > 0)) { setQuote(null); setQuoteError(''); return }
    const p = new URLSearchParams({ from: f.origin_town, to: f.destination_town, service: f.service, weight: f.weight_kg })
    const t = setTimeout(() => {
      call('GET', `/quote?${p}`).then((q) => { setQuote(q); setQuoteError('') }).catch((e) => { setQuote(null); setQuoteError(e.message) })
    }, 250)
    return () => clearTimeout(t)
  }, [f.origin_town, f.destination_town, f.service, f.weight_kg])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { setBooked(await call('POST', '/parcels', { ...f, weight_kg: Number(f.weight_kg) })) } catch (err) { setError(err.message) }
    setBusy(false)
  }

  if (booked) {
    return (
      <div className="shell page">
        <div className="panel done">
          <p className="eyebrow">PARCEL BOOKED</p>
          <h1>Your waybill number</h1>
          <p className="waybill">{booked.waybill}</p>
          <p>{f.origin_town} → {f.destination_town} · {booked.service_label} · <strong>{money(booked.price)}</strong></p>
          <p className="muted">Keep this number. A Bakie team member will arrange your collection and assign a driver.</p>
          <div className="row-actions">
            <a className="button primary" href={`#/track/${booked.waybill}`}>Track this parcel</a>
            <a className="button outline" href="#/send" onClick={() => window.location.reload()}>Send another</a>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="shell page">
      <p className="eyebrow">SEND A PARCEL</p>
      <h1>Get a quote and book</h1>
      {!session && <p className="muted">You can book as a guest, or <button type="button" className="text-button" onClick={openAuth}>sign in</button> to keep all your parcels in one place.</p>}
      <form className="panel form-grid" onSubmit={submit}>
        <label>Collect from
          <select value={f.origin_town} onChange={set('origin_town')} required>
            <option value="">Choose a town</option>
            {options?.towns.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label>Deliver to
          <select value={f.destination_town} onChange={set('destination_town')} required>
            <option value="">Choose a town</option>
            {options?.towns.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <fieldset className="full-row">
          <legend>Delivery speed</legend>
          <div className="speeds">
            {options?.services.map((s) => (
              <label key={s.id} className={`speed${f.service === s.id ? ' on' : ''}`}>
                <input type="radio" name="service" value={s.id} checked={f.service === s.id} onChange={set('service')} />
                <strong>{s.label}</strong><span>{s.eta}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>Weight (kg)<input type="number" min="0.1" max="70" step="0.1" value={f.weight_kg} onChange={set('weight_kg')} required /></label>
        <label>What are you sending? (optional)<input value={f.description} onChange={set('description')} maxLength={200} /></label>

        <div className={`quote-box full-row${quote ? ' ready' : ''}`} role="status">
          {quote ? <><span>Estimated price</span><strong>{money(quote.price)}</strong><small>{quote.service_label} · about {quote.km} km · {quote.eta}</small></>
            : <span>{quoteError || 'Choose your towns and weight to see the price.'}</span>}
        </div>

        <label>Collection address<input value={f.pickup_address} onChange={set('pickup_address')} maxLength={200} required /></label>
        <label>Delivery address<input value={f.delivery_address} onChange={set('delivery_address')} maxLength={200} required /></label>
        <label>Your name<input value={f.sender_name} onChange={set('sender_name')} required /></label>
        <label>Your phone<input type="tel" value={f.sender_phone} onChange={set('sender_phone')} placeholder="+27 82 123 4567" required /></label>
        <label>Recipient name<input value={f.recipient_name} onChange={set('recipient_name')} required /></label>
        <label>Recipient phone<input type="tel" value={f.recipient_phone} onChange={set('recipient_phone')} required /></label>

        {error && <p className="error full-row" role="alert">{error}</p>}
        <button className="button primary full-row" disabled={busy || !quote}>{busy ? 'Booking…' : quote ? `Book parcel · ${money(quote.price)}` : 'Book parcel'}</button>
      </form>
    </div>
  )
}

export function Track({ waybill: initial }) {
  const [waybill, setWaybill] = useState(initial || '')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const lookup = async (value) => {
    const w = value.trim()
    if (!w) return
    setBusy(true)
    setError('')
    setResult(null)
    try { setResult(await call('GET', `/track/${encodeURIComponent(w)}`)) } catch (err) { setError(err.message) }
    setBusy(false)
  }

  useEffect(() => { if (initial) { setWaybill(initial); lookup(initial) } }, [initial])

  const submit = (e) => {
    e.preventDefault()
    window.location.hash = `#/track/${waybill.trim().toUpperCase()}`
    if (waybill.trim().toUpperCase() === initial) lookup(waybill)
  }

  return (
    <div className="shell page">
      <p className="eyebrow">TRACK A PARCEL</p>
      <h1>Want to track your parcel?</h1>
      <form className="panel track-row" onSubmit={submit}>
        <label>Waybill number<input value={waybill} onChange={(e) => setWaybill(e.target.value)} placeholder="e.g. BK123456" /></label>
        <button className="button primary" disabled={busy}>{busy ? 'Looking…' : 'Go'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className="panel">
          <div className="track-head">
            <div><p className="eyebrow">{result.waybill}</p><h2>{result.origin_town} → {result.destination_town}</h2><p className="muted">{result.service_label}</p></div>
            <span className={`pill status-${result.status}`}>{result.status_label}</span>
          </div>
          <ol className="timeline">
            {result.events.map((e, i) => (
              <li key={i}><strong>{e.label}</strong><span>{e.note}</span><time>{when(e.created_at)}</time></li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

export function MyParcels({ openAuth, session }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (session) client.authed('GET', '/courier/my/parcels').then(setRows).catch((e) => setError(e.message))
  }, [session])

  return (
    <div className="shell page">
      <p className="eyebrow">MY PARCELS</p>
      <h1>Parcels you have sent</h1>
      {!session ? <p className="muted"><button type="button" className="text-button" onClick={openAuth}>Sign in</button> to see your parcels.</p> : (
        <>
          {error && <p className="error">{error}</p>}
          {rows && rows.length === 0 && <p className="muted">No parcels yet. <a href="#/send"><strong>Send your first parcel</strong></a>.</p>}
          <div className="parcel-list">
            {rows?.map((r) => (
              <a key={r.waybill} className="panel parcel-row" href={`#/track/${r.waybill}`}>
                <div><strong>{r.waybill}</strong><span>{r.origin_town} → {r.destination_town} · {r.service_label}</span><small>To {r.recipient_name} · {when(r.created_at)}</small></div>
                <div className="parcel-right"><span className={`pill status-${r.status}`}>{r.status_label}</span><strong>{money(r.price)}</strong></div>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

const TYPE_LABEL = { taxi: 'Taxi', bakkie: 'Bakkie', minibus: 'Minibus taxi', maxi_taxi: 'Maxi taxi', bus: 'Bus' }

export function Drivers() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  useEffect(() => { call('GET', '/drivers').then(setRows).catch((e) => setError(e.message)) }, [])
  const types = [...new Set((rows || []).map((r) => r.type))]
  const shown = (rows || []).filter((r) => filter === 'all' || r.type === filter)

  return (
    <div className="shell page">
      <p className="eyebrow">OUR DRIVERS</p>
      <h1>Drivers and vehicles ready to carry your parcel</h1>
      <p className="muted">Every driver and vehicle registered on the MyRoad network.</p>
      {error && <p className="error">{error}</p>}
      {rows && types.length > 1 && (
        <div className="chip-row">
          {['all', ...types].map((t) => <button key={t} type="button" className={`chip ${filter === t ? 'on' : ''}`} onClick={() => setFilter(t)}>{t === 'all' ? 'All' : TYPE_LABEL[t] || t}</button>)}
        </div>
      )}
      {rows && rows.length === 0 && <p className="muted">No drivers registered yet.</p>}
      <div className="parcel-list">
        {shown.map((r) => (
          <div key={r.id} className="panel parcel-row">
            <div>
              <strong>{r.driver}</strong>
              <span>{TYPE_LABEL[r.type] || r.type} · {r.vehicle}{r.capacity ? ` · ${r.capacity} seats` : ''}</span>
              <small>Plate {r.plate}{r.areas.length ? ` · ${r.areas.join(', ')}` : ''}</small>
              {r.routes.length > 0 && <small>Courier routes: {r.routes.map((x) => `${x.origin} → ${x.destination}`).join(', ')}</small>}
            </div>
            <div className="parcel-right">{r.courier_approved && <span className="pill status-delivered">Courier approved</span>}</div>
          </div>
        ))}
      </div>
      <p><a href="#/send"><strong>Send a parcel</strong></a></p>
    </div>
  )
}
