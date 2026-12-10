import { useCallback, useEffect, useState } from 'react'
import { api, getSession, login, logout } from './api.js'
import './App.css'
import logo from './assets/logo.png'
import logoLight from './assets/logo-light.png'

const fmtDate = (s) => (s ? new Date(s).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const fmtTime = (s) =>
  new Date(s).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function useLoad(path) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    api('GET', path).then((d) => { setData(d); setError('') }).catch((e) => setError(e.message))
  }, [path])
  useEffect(() => { reload() }, [reload])
  return { data, error, reload }
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await login(email, password) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <div className="login">
      <form onSubmit={submit} className="panel">
        <div className="login-brand">
          <img src={logo} alt="MyRoad - Load and Ride" />
        </div>
        <p className="login-intro">Admin portal</p>
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}

function Overview() {
  const { data, error } = useLoad('/admin/stats')
  if (error) return <p className="error">{error}</p>
  if (!data) return <p className="muted">Loading…</p>
  const cards = [
    ['Users', data.users],
    ['Drivers', data.drivers],
    ['Active memberships', data.active_subscriptions],
    ['Expiring in 7 days', data.expiring_soon, data.expiring_soon > 0],
    ['Upcoming trips', data.upcoming_trips],
    ['Total trips', data.total_trips],
  ]
  return (
    <div className="stats">
      {cards.map(([label, value, warn]) => (
        <div key={label} className={`stat${warn ? ' warn' : ''}`}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}

function Drivers() {
  const { data, error, reload } = useLoad('/admin/drivers')
  const [msg, setMsg] = useState('')

  const act = async (id, body, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return
    try { await api('POST', `/admin/drivers/${id}/subscription`, body); setMsg(''); reload() } catch (e) { setMsg(e.message) }
  }

  if (error) return <p className="error">{error}</p>
  if (!data) return <p className="muted">Loading…</p>
  return (
    <>
      {msg && <p className="error">{msg}</p>}
      <table>
        <thead><tr><th>Driver</th><th>Vehicle</th><th>Membership</th><th>Expires</th><th>Trips</th><th /></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.id}>
              <td>{d.full_name}<small>{d.email || d.phone_number}</small></td>
              <td>{d.vehicle_make || '—'}<small>{d.license_plate}</small></td>
              <td><span className={`pill ${d.sub_active ? 'ok' : 'bad'}`}>{d.sub_active ? 'Active' : d.sub_status || 'None'}</span></td>
              <td>{fmtDate(d.end_date)}</td>
              <td>{d.trips}</td>
              <td className="actions">
                <button className="btn sm" onClick={() => act(d.id, { action: 'extend', days: 30 })}>+30 days</button>
                {d.sub_active && (
                  <button className="btn sm ghost" onClick={() => act(d.id, { action: 'cancel' }, `Cancel ${d.full_name}'s membership?`)}>Cancel</button>
                )}
              </td>
            </tr>
          ))}
          {data.length === 0 && <tr><td colSpan="6" className="muted">No drivers yet.</td></tr>}
        </tbody>
      </table>
    </>
  )
}

function Users({ me }) {
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const { data, error, reload } = useLoad(`/admin/users?q=${encodeURIComponent(term)}`)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])

  const toggle = async (u) => {
    try { await api('PATCH', `/admin/users/${u.id}`, { is_active: !u.is_active }); setMsg(''); reload() } catch (e) { setMsg(e.message) }
  }

  return (
    <>
      <input className="search" placeholder="Search name, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
      {(error || msg) && <p className="error">{error || msg}</p>}
      {!data ? <p className="muted">Loading…</p> : (
        <table>
          <thead><tr><th>User</th><th>Roles</th><th>Joined</th><th>Last login</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}<small>{u.email || u.phone_number}</small></td>
                <td>{u.roles.map((r) => <span key={r} className="pill">{r}</span>)}</td>
                <td>{fmtDate(u.created_at)}</td>
                <td>{fmtDate(u.last_login_at)}</td>
                <td><span className={`pill ${u.is_active ? 'ok' : 'bad'}`}>{u.is_active ? 'Active' : 'Disabled'}</span></td>
                <td className="actions">
                  {u.id !== me.id && <button className="btn sm ghost" onClick={() => toggle(u)}>{u.is_active ? 'Disable' : 'Enable'}</button>}
                </td>
              </tr>
            ))}
            {data.length === 0 && <tr><td colSpan="6" className="muted">No users found.</td></tr>}
          </tbody>
        </table>
      )}
    </>
  )
}

function Trips() {
  const [status, setStatus] = useState('scheduled')
  const { data, error, reload } = useLoad(`/admin/trips${status ? `?status=${status}` : ''}`)
  const [msg, setMsg] = useState('')

  const cancel = async (id) => {
    if (!window.confirm('Cancel this trip?')) return
    try { await api('POST', `/admin/trips/${id}/cancel`); setMsg(''); reload() } catch (e) { setMsg(e.message) }
  }

  return (
    <>
      <select className="search" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        <option value="scheduled">Scheduled</option>
        <option value="cancelled">Cancelled</option>
        <option value="completed">Completed</option>
      </select>
      {(error || msg) && <p className="error">{error || msg}</p>}
      {!data ? <p className="muted">Loading…</p> : (
        <table>
          <thead><tr><th>Route</th><th>Departs</th><th>Driver</th><th>Service</th><th>Price</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.map((t) => (
              <tr key={t.id}>
                <td>{t.origin_name} → {t.destination_name}</td>
                <td>{fmtTime(t.departure_time)}</td>
                <td>{t.driver_name}</td>
                <td>{t.vehicle_type}</td>
                <td>{t.currency_symbol} {t.price.toLocaleString()}</td>
                <td><span className={`pill ${t.status === 'scheduled' ? 'ok' : t.status === 'cancelled' ? 'bad' : ''}`}>{t.status}</span></td>
                <td className="actions">
                  {t.status === 'scheduled' && <button className="btn sm ghost" onClick={() => cancel(t.id)}>Cancel</button>}
                </td>
              </tr>
            ))}
            {data.length === 0 && <tr><td colSpan="7" className="muted">No trips.</td></tr>}
          </tbody>
        </table>
      )}
    </>
  )
}

const PARCEL_STATUSES = [['booked', 'Booked'], ['collected', 'Collected'], ['in_transit', 'In transit'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']]

function Parcels() {
  const [status, setStatus] = useState('')
  const { data, error, reload } = useLoad(`/courier/admin/parcels${status ? `?status=${status}` : ''}`)
  const [msg, setMsg] = useState('')

  const move = async (p, next) => {
    let driver_email
    if (next === 'collected' && !p.driver_name) {
      driver_email = window.prompt('Assign an approved courier driver (email), or leave blank:') || undefined
    }
    try { await api('POST', `/courier/admin/parcels/${p.id}/status`, { status: next, driver_email }); setMsg(''); reload() } catch (e) { setMsg(e.message) }
  }

  return (
    <>
      <select className="search" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {PARCEL_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {(error || msg) && <p className="error">{error || msg}</p>}
      {!data ? <p className="muted">Loading…</p> : (
        <table>
          <thead><tr><th>Waybill</th><th>Route</th><th>Sender → Recipient</th><th>Service</th><th>Price</th><th>Driver</th><th>Status</th></tr></thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id}>
                <td>{p.waybill}<br /><span className="muted">{fmtTime(p.created_at)}</span></td>
                <td>{p.origin_town} → {p.destination_town}<br /><span className="muted">{p.pickup_address} / {p.delivery_address}</span></td>
                <td>{p.sender_name} {p.sender_phone}<br />{p.recipient_name} {p.recipient_phone}</td>
                <td>{p.service.replace('_', ' ')}<br /><span className="muted">{p.weight_kg} kg</span></td>
                <td>R {p.price.toLocaleString()}</td>
                <td>{p.driver_name || '—'}</td>
                <td>
                  <select value={p.status} onChange={(e) => move(p, e.target.value)}>
                    {PARCEL_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </td>
              </tr>
            ))}
            {data.length === 0 && <tr><td colSpan="7" className="muted">No parcels.</td></tr>}
          </tbody>
        </table>
      )}
    </>
  )
}
function Courier() {
  const { data, error, reload } = useLoad('/courier/admin/applications')
  const [verified, setVerified] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(null)

  const review = async (id, action) => {
    if (action === 'approve' && !verified[id]) {
      setMessage('Verify and confirm vehicle-owner consent before approving.')
      return
    }
    if (!window.confirm(`${action === 'approve' ? 'Approve' : 'Reject'} this courier application?`)) return
    setBusy(id)
    setMessage('')
    try {
      await api('POST', `/courier/admin/applications/${id}/review`, { action, owner_consent_verified: !!verified[id] })
      setVerified((current) => ({ ...current, [id]: false }))
      reload()
    } catch (err) { setMessage(err.message) } finally { setBusy(null) }
  }

  if (error) return <p className="error">{error}</p>
  if (!data) return <p className="muted">Loading courier applications…</p>
  return (
    <div className="courier-applications">
      <p className="muted">Review driver opt-ins and routes. Approval requires an active registered MyRoad vehicle and verified owner consent.</p>
      {message && <p className="error" role="alert">{message}</p>}
      {data.length === 0 && <p className="muted">No courier applications yet.</p>}
      {data.map((a) => (
        <article className="courier-card" key={a.id}>
          <div className="courier-heading"><div><h2>{a.full_name}</h2><p className="muted">{a.email || a.phone_number}</p></div><span className={`pill ${a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : ''}`}>{a.status}</span></div>
          <p><strong>Vehicle:</strong> {a.vehicle_details} · {a.vehicle_plate}</p>
          <p><strong>Owner supplied by driver:</strong> {a.owner_name}</p>
          <p><strong>MyRoad vehicle:</strong> {a.registered_vehicle_id ? `Matched ${a.registered_plate} (${a.registered_vehicle_active ? 'active' : 'inactive'}); owner: ${a.registered_owner || 'not recorded'}; driver: ${a.registered_driver || 'not recorded'}` : 'No registered vehicle matched this plate. Register the vehicle before approval.'}</p>
          <p><strong>Routes:</strong> {a.routes.map((r) => `${r.origin} → ${r.destination}`).join('; ')}</p>
          <p className="muted">Submitted {fmtDate(a.created_at)}{a.reviewed_at ? ` · Reviewed ${fmtDate(a.reviewed_at)}` : ''}</p>
          {a.status === 'pending' && <>
            <label className="consent"><input type="checkbox" checked={!!verified[a.id]} onChange={(e) => setVerified((current) => ({ ...current, [a.id]: e.target.checked }))} /> I have verified the vehicle owner’s consent.</label>
            <div className="review-actions"><button className="btn sm" disabled={busy !== null || !verified[a.id] || !a.registered_vehicle_active} onClick={() => review(a.id, 'approve')}>Approve</button><button className="btn sm ghost" disabled={busy !== null} onClick={() => review(a.id, 'reject')}>Reject</button></div>
          </>}
        </article>
      ))}
    </div>
  )
}

const TABS = [
  ['overview', 'Overview'],
  ['drivers', 'Drivers'],
  ['users', 'Users'],
  ['trips', 'Trips'],
  ['courier', 'Bakie Courier'],
  ['parcels', 'Parcels'],
]

export default function App() {
  const [session, setSession] = useState(getSession)
  const [tab, setTab] = useState('overview')

  useEffect(() => {
    const on = () => setSession(getSession())
    window.addEventListener('session', on)
    return () => window.removeEventListener('session', on)
  }, [])

  if (!session) return <Login />

  return (
    <div className="shell">
      <aside>
        <div className="brand-lockup">
          <img className="brand-logo" src={logoLight} alt="MyRoad - Load and Ride" />
        </div>
        <div className="workspace-label">ADMINISTRATION</div>
        <nav>
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        <div className="me">
          <div>{session.user.full_name}</div>
          <button className="link" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main>
        <h1>{TABS.find(([id]) => id === tab)[1]}</h1>
        {tab === 'overview' && <Overview />}
        {tab === 'drivers' && <Drivers />}
        {tab === 'users' && <Users me={session.user} />}
        {tab === 'trips' && <Trips />}
        {tab === 'courier' && <Courier />}
        {tab === 'parcels' && <Parcels />}
      </main>
    </div>
  )
}
