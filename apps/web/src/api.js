import { getSession } from './session.js'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

export async function get(path) {
  const res = await fetch(`${API}${path}`)
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`)
  return res.json()
}

// Sends the token when signed in so bookings and requests show up in the user's dashboard.
export async function post(path, body) {
  const token = getSession()?.accessToken
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`)
  return res.json()
}
