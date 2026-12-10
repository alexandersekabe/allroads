import { useEffect, useState } from 'react'
import AreaPicker from './AreaPicker.jsx'
import { get } from './api.js'

const TYPES = [
  ['', 'Any service'],
  ['taxi', 'Taxi'],
  ['maxi_taxi', 'Maxi taxi'],
  ['bus', 'Bus'],
  ['bakkie', 'Bakkie / haulage'],
]
const LABEL = Object.fromEntries(TYPES)
const ICON = { taxi: '🚗', maxi_taxi: '🚐', bus: '🚌', bakkie: '🛻', other: '🚚' }

const fmtTime = (s) =>
  new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function PublishedTrips({ country }) {
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [vehicle, setVehicle] = useState('')
  const [date, setDate] = useState('')
  const [filters, setFilters] = useState({})
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [resetKey, setResetKey] = useState(0)

  useEffect(() => {
    const p = new URLSearchParams()
    if (filters.origin) p.set('origin_area_id', filters.origin)
    if (filters.destination) p.set('destination_area_id', filters.destination)
    if (filters.vehicle) p.set('vehicle_type', filters.vehicle)
    if (filters.date) p.set('date', filters.date)
    get(`/published-trips?${p}`)
      .then((rows) => { setTrips(rows); setError('') })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [filters])

  const submit = (e) => {
    e.preventDefault()
    setLoading(true)
    setFilters({ origin: origin?.id, destination: destination?.id, vehicle, date })
  }

  const reset = () => {
    setOrigin(null)
    setDestination(null)
    setVehicle('')
    setDate('')
    setResetKey((k) => k + 1)
    setLoading(true)
    setFilters({})
  }

  const filtered = Boolean(filters.origin || filters.destination || filters.vehicle || filters.date)

  return (
    <section className="trips">
      <h2>Planned trips</h2>
      <p className="page-sub">Trips published by drivers and operators. Search by route, service and date.</p>

      <form className="trip-form" onSubmit={submit}>
        <AreaPicker key={`o-${resetKey}`} label="From" country={country} value={origin} onChange={setOrigin} />
        <AreaPicker key={`d-${resetKey}`} label="To" country={country} value={destination} onChange={setDestination} />
        <label>
          <span>Service</span>
          <select value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="trip-actions">
          <button type="submit" className="btn btn-sm">Search trips</button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={reset}>Clear</button>
        </div>
      </form>

      {error && <p className="error">{error}</p>}
      {loading ? <p>Loading…</p> : (
        <p className="muted">
          {filtered ? `${trips.length} trip${trips.length === 1 ? '' : 's'} found` : `All upcoming trips (${trips.length})`}
        </p>
      )}

      <div className="trip-list">
        {trips.map((t) => (
          <div key={t.id} className="card trip">
            <span className="icon">{ICON[t.vehicle_type] || '🚚'}</span>
            <div className="trip-main">
              <h3>{t.origin_name} → {t.destination_name}</h3>
              <p>
                {fmtTime(t.departure_time)} · {LABEL[t.vehicle_type] || t.vehicle_type}
                {t.vehicle_make ? ` (${t.vehicle_make})` : ''}
              </p>
              <p>By {t.driver_name}{t.seats_available != null ? ` · ${t.seats_available} seats left` : ''}</p>
              {t.notes && <p className="muted">{t.notes}</p>}
            </div>
            <div className="price">{t.currency_symbol} {t.price.toLocaleString()}</div>
          </div>
        ))}
      </div>
      {!loading && !error && trips.length === 0 && (
        <p className="muted">{filtered ? 'No trips match your search. Try other dates or areas.' : 'No trips published yet.'}</p>
      )}
    </section>
  )
}
