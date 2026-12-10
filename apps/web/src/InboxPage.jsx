import { useCallback, useEffect, useState } from 'react'
import { authed } from './session.js'
import { dashboardsFor } from './roles.js'
import Avatar from './Avatar.jsx'

const fmt = (s) => new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const TYPE = { taxi: 'Minibus taxi', maxi_taxi: 'Maxi taxi', bus: 'Bus' }
const STATUS = { pending: 'Waiting for driver', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', open: 'Waiting for replies', responded: 'Driver replied', closed: 'Closed' }

const Status = ({ value }) => <span className={`status status-${value}`}>{STATUS[value] || value}</span>

export default function InboxPage({ session }) {
  const { user } = session
  const roles = user.roles || []
  const provider = roles.includes('driver') || roles.includes('owner')
  const [notes, setNotes] = useState([])
  const [rides, setRides] = useState([])
  const [myRequests, setMyRequests] = useState([])
  const [bookings, setBookings] = useState([])
  const [requests, setRequests] = useState([])
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [n, r, q] = await Promise.all([authed('GET', '/notifications'), authed('GET', '/my/bookings'), authed('GET', '/my/requests')])
      setNotes(n); setRides(r); setMyRequests(q)
      if (provider) {
        setBookings(await authed('GET', '/bookings/incoming'))
        // Open requests are for drivers; owners who are not drivers get 403 and simply see none.
        setRequests(await authed('GET', '/ride-requests/open').catch(() => []))
      }
      setError('')
      authed('POST', '/notifications/read').catch(() => {})
    } catch (e) { setError(e.message) }
  }, [provider])

  useEffect(() => { load() }, [load])

  const answer = async (id, status) => {
    try { await authed('PATCH', `/bookings/${id}`, { status }); load() } catch (e) { setError(e.message) }
  }

  const respond = async (r) => {
    const price = window.prompt(`Your price for ${r.origin_name} to ${r.destination_name}? (R, leave blank to agree later)`)
    if (price === null) return
    const message = window.prompt('Message to the passenger (optional)') || ''
    try { await authed('POST', `/ride-requests/${r.id}/respond`, { price: price.trim(), message }); load() } catch (e) { setError(e.message) }
  }

  const upcoming = rides.filter((b) => new Date(b.departure_time) >= new Date() && b.status !== 'declined' && b.status !== 'cancelled')
  const past = rides.filter((b) => !upcoming.includes(b))
  const replies = myRequests.reduce((n, r) => n + r.responses.length, 0)
  const pending = bookings.filter((b) => b.status === 'pending')
  const rest = bookings.filter((b) => b.status !== 'pending')
  const unread = notes.filter((n) => !n.read_at).length
  const dashboards = roles.some((r) => ['admin', 'owner', 'driver'].includes(r)) ? dashboardsFor(roles) : []

  const Ride = ({ b }) => (
    <div className="card trip">
      <div className="trip-main">
        <h3>{b.origin_name} → {b.destination_name}</h3>
        <p>{fmt(b.departure_time)} · {b.seats} seat{b.seats > 1 ? 's' : ''}{b.vehicle_type ? ` · ${TYPE[b.vehicle_type] || b.vehicle_type}` : ''}</p>
        <p>Driver {b.driver_name}{b.status === 'confirmed' && b.driver_phone ? <> · <a href={`tel:${b.driver_phone}`}>{b.driver_phone}</a></> : ''}</p>
      </div>
      <div className="ride-side"><Status value={b.status} /><span className="price">R{Number(b.price) * b.seats}</span></div>
    </div>
  )

  return (
    <div className="container section">
      <div className="card dash-head">
        <Avatar user={user} size={104} editable />
        <div className="dash-who">
          <h1>Hi {user.full_name?.split(' ')[0] || 'there'} 👋</h1>
          <p>{user.email}{user.phone_number ? ` · ${user.phone_number}` : ''}</p>
          <div className="chips">{(roles.length ? roles : ['passenger']).map((r) => <span key={r} className="chip on">{r}</span>)}</div>
          <div className="actions" style={{ marginTop: 14 }}>
            <a href="#/ride" className="btn btn-sm">Choose a ride</a>
            {dashboards.map((d) => <a key={d.role} href={d.href} className="btn btn-sm btn-ghost">{d.label}</a>)}
            <a href="#/profile" className="btn btn-sm btn-ghost">Profile</a>
          </div>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="grid dash-stats">
        <div className="stat-card"><span>Upcoming rides</span><strong>{upcoming.length}</strong></div>
        <div className="stat-card"><span>Rides taken</span><strong>{past.filter((b) => b.status === 'confirmed').length}</strong></div>
        <div className="stat-card"><span>My requests</span><strong>{myRequests.length}</strong></div>
        <div className="stat-card hl"><span>Driver replies</span><strong>{replies}</strong></div>
      </div>

      <h2>My rides</h2>
      <div className="trip-list">
        {upcoming.map((b) => <Ride key={b.id} b={b} />)}
        {upcoming.length === 0 && <p className="muted">No upcoming rides. <a href="#/ride">Choose a ride</a> to book your seat.</p>}
      </div>
      {past.length > 0 && (
        <>
          <h2 style={{ marginTop: 32 }}>Past rides</h2>
          <div className="trip-list">{past.map((b) => <Ride key={b.id} b={b} />)}</div>
        </>
      )}

      <h2 style={{ marginTop: 32 }}>My ride requests</h2>
      <div className="trip-list">
        {myRequests.map((r) => (
          <div key={r.id} className="card trip" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="trip-main">
                <h3>{r.origin_name} → {r.destination_name}</h3>
                <p>{TYPE[r.vehicle_type]} · {r.seats} seat{r.seats > 1 ? 's' : ''}{r.travel_date ? ` · ${r.travel_date}` : ''} · asked {fmt(r.created_at)}</p>
              </div>
              <Status value={r.status} />
            </div>
            {r.responses.map((x, i) => (
              <div key={i} className="reply">
                <Avatar user={{ full_name: x.driver_name, photo_url: x.driver_photo }} size={40} />
                <div className="trip-main">
                  <strong>{x.driver_name}{x.price !== null ? ` · R${Number(x.price)}` : ''}</strong>
                  {x.message && <p>“{x.message}”</p>}
                </div>
                {x.driver_phone && <a className="btn btn-sm" href={`tel:${x.driver_phone}`}>Call</a>}
              </div>
            ))}
          </div>
        ))}
        {myRequests.length === 0 && <p className="muted">No requests yet. If no trip is listed, you can ask drivers for one.</p>}
      </div>

      {provider && (
        <>
          <h2 style={{ marginTop: 40 }}>Booking requests for your trips</h2>
          <div className="trip-list">
            {pending.map((b) => (
              <div key={b.id} className="card trip">
                <div className="trip-main">
                  <h3>{b.origin_name} → {b.destination_name}</h3>
                  <p>{fmt(b.departure_time)} · {b.seats} seat{b.seats > 1 ? 's' : ''}</p>
                  <p>{b.passenger_name} · <a href={`tel:${b.passenger_phone}`}>{b.passenger_phone}</a></p>
                  {b.message && <p className="muted">“{b.message}”</p>}
                </div>
                <div className="trip-actions">
                  <button className="btn btn-sm" onClick={() => answer(b.id, 'confirmed')}>Confirm</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => answer(b.id, 'declined')}>Decline</button>
                </div>
              </div>
            ))}
            {pending.length === 0 && <p className="muted">No pending booking requests.</p>}
          </div>

          <h2 style={{ marginTop: 32 }}>Open ride requests</h2>
          <div className="trip-list">
            {requests.map((r) => (
              <div key={r.id} className="card trip">
                <div className="trip-main">
                  <h3>{r.origin_name} → {r.destination_name}</h3>
                  <p>{r.vehicle_type.replace('_', ' ')} · {r.seats} seat{r.seats > 1 ? 's' : ''}{r.travel_date ? ` · ${r.travel_date}` : ''}</p>
                  <p>{r.passenger_name}</p>
                  {r.notes && <p className="muted">“{r.notes}”</p>}
                </div>
                {r.responded ? <span className="status status-confirmed">Responded</span> : <button className="btn btn-sm" onClick={() => respond(r)}>Respond</button>}
              </div>
            ))}
            {requests.length === 0 && <p className="muted">No open ride requests for your areas.</p>}
          </div>

          {rest.length > 0 && (
            <>
              <h2 style={{ marginTop: 32 }}>Answered bookings</h2>
              <div className="table-wrap">
                <table className="otable">
                  <thead><tr><th>Trip</th><th>Passenger</th><th>Seats</th><th>Status</th></tr></thead>
                  <tbody>{rest.map((b) => (
                    <tr key={b.id}><td>{b.origin_name} → {b.destination_name}<small>{fmt(b.departure_time)}</small></td><td>{b.passenger_name}</td><td>{b.seats}</td><td>{b.status}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      <h2 style={{ marginTop: 40 }}>Notifications{unread > 0 && <span className="status status-pending" style={{ marginLeft: 8 }}>{unread} new</span>}</h2>
      <div className="trip-list">
        {notes.map((n) => (
          <div key={n.id} className="card trip">
            <div className="trip-main">
              <h3>{n.title}</h3>
              <p>{n.body}</p>
              <p className="muted">{fmt(n.created_at)}</p>
            </div>
          </div>
        ))}
        {notes.length === 0 && <p className="muted">No notifications yet.</p>}
      </div>
    </div>
  )
}
