import { dashboardsFor } from './roles.js'
import Avatar from './Avatar.jsx'

export default function ProfilePage({ session }) {
  const { user } = session
  const rows = [
    ['Name', user.full_name],
    ['Email', user.email],
    ['Phone', user.phone_number],
    ['Roles', user.roles?.length ? user.roles.join(', ') : 'user'],
  ]

  return (
    <div className="container section">
      <h1 className="page-title">Profile</h1>
      <p className="page-sub">Your MyRoad account details.</p>
      <div className="card profile">
        <Avatar user={user} size={96} editable />
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>
          ))}
        </dl>
      </div>
      <div className="actions" style={{ marginTop: 20 }}>
        {dashboardsFor(user.roles).map((d) => <a key={d.role} href={d.href} className="btn btn-sm">{d.label}</a>)}
      </div>
    </div>
  )
}
