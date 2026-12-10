import { useEffect, useRef, useState } from 'react'
import { logout } from './session.js'
import { dashboardsFor } from './roles.js'
import { initials } from './Avatar.jsx'

export default function UserMenu({ user }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const dashboards = dashboardsFor(user.roles)

  useEffect(() => {
    if (!open) return
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  const signOut = () => logout().then(() => { setOpen(false); window.location.hash = '#/' })

  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className="user-initials" aria-label={`Account menu for ${user.full_name || 'you'}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {initials(user.full_name)}
      </button>
      {open && (
        <div className="user-menu-list" role="menu">
          <a role="menuitem" href="#/profile" onClick={() => setOpen(false)}>Profile</a>
          <a role="menuitem" href="#/inbox" onClick={() => setOpen(false)}>Inbox</a>
          {dashboards.filter((d) => d.href !== '#/inbox').map((d) => (
            <a key={d.role} role="menuitem" href={d.href} onClick={() => setOpen(false)}>{d.label}</a>
          ))}
          {!user.roles?.some((r) => r === 'driver' || r === 'owner' || r === 'admin') && (
            <a role="menuitem" href="#/drivers" onClick={() => setOpen(false)}>Become a driver / owner</a>
          )}
          <button type="button" role="menuitem" onClick={signOut}>Log out</button>
        </div>
      )}
    </div>
  )
}
