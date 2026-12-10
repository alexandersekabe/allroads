const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
const KEY = 'allroads.admin.session'

export const getSession = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null }
}

const save = (s) => {
  if (s) localStorage.setItem(KEY, JSON.stringify(s))
  else localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('session'))
}

async function request(method, path, body, token) {
  let res
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw Object.assign(new Error('Cannot reach the MyRoad API. Check that the API is running and VITE_API_URL is correct.'), { status: 0 })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status })
  return data
}

export async function login(email, password) {
  const s = await request('POST', '/auth/login', { email, password, device: 'admin' })
  if (!s.user.roles.includes('admin')) throw new Error('This account does not have admin access.')
  save(s)
}

export async function logout() {
  const s = getSession()
  if (s?.refreshToken) await request('POST', '/auth/logout', { refreshToken: s.refreshToken }).catch(() => {})
  save(null)
}

// Authenticated call; refreshes the short-lived access token once on 401.
export async function api(method, path, body) {
  try {
    return await request(method, path, body, getSession()?.accessToken)
  } catch (err) {
    if (err.status !== 401) throw err
    try {
      const next = await request('POST', '/auth/refresh', { refreshToken: getSession()?.refreshToken })
      save({ ...getSession(), ...next })
    } catch (refreshError) {
      if (refreshError.status !== 401) throw refreshError
      await logout()
      throw new Error('Session expired. Please log in again.')
    }
    return request(method, path, body, getSession().accessToken)
  }
}
