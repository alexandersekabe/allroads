export const ADMIN_URL = import.meta.env.VITE_ADMIN_URL || 'http://localhost:5174'

// Dashboards in priority order; a user with several roles lands on the first one they hold.
const DASHBOARDS = [
  { role: 'admin', label: 'Admin dashboard', href: ADMIN_URL, external: true },
  { role: 'owner', label: 'Owner dashboard', href: '#/owner' },
  { role: 'driver', label: 'Driver dashboard', href: '#/driver' },
]
const USER_DASHBOARD = { role: 'user', label: 'My dashboard', href: '#/inbox' }

export const dashboardsFor = (roles = []) => {
  const mine = DASHBOARDS.filter((d) => roles.includes(d.role))
  return mine.length ? mine : [USER_DASHBOARD]
}

export const primaryDashboard = (roles) => dashboardsFor(roles)[0]

export const goTo = (d) => {
  if (d.external) window.location.href = d.href
  else window.location.hash = d.href
}
