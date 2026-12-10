import { createClient } from '@allroads/shared'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

const client = createClient({
  baseUrl: API,
  device: 'web',
  storage: {
    get: (k) => localStorage.getItem(k),
    set: (k, v) => localStorage.setItem(k, v),
    remove: (k) => localStorage.removeItem(k),
  },
})

// App.jsx listens for this event to re-render on login/logout.
client.subscribe(() => window.dispatchEvent(new Event('session')))

export const getSession = client.getSession
export const login = client.login
export const register = client.register
export const logout = client.logout
export const authed = client.authed
export const updateUser = client.updateUser

// Authenticated file download (e.g. CSV).
export async function download(path, filename) {
  const res = await client.request('GET', path)
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`)
  const url = URL.createObjectURL(await res.blob())
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
