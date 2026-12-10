import { useEffect, useState } from 'react'
import client from './session.js'
import Home from './Home.jsx'
import { Drivers, MyParcels, Send, Track } from './Parcels.jsx'

const getRoute = () => {
  const h = window.location.hash
  if (h.startsWith('#/send')) return { page: 'send' }
  if (h.startsWith('#/track')) return { page: 'track', waybill: decodeURIComponent(h.slice(8)).toUpperCase() }
  if (h.startsWith('#/parcels')) return { page: 'parcels' }
  if (h.startsWith('#/drivers')) return { page: 'drivers' }
  return { page: 'home' }
}

function AuthForm({ onClose }) {
  const [registering, setRegistering] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (registering) {
        await client.register({ ...form, full_name: form.full_name.trim(), email: form.email.trim(), phone: form.phone.trim(), country_iso2: 'ZA' })
      } else {
        await client.login(form.email.trim(), form.password)
      }
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth-card" aria-labelledby="auth-heading">
      <div className="auth-top">
        <div><p className="eyebrow">YOUR ACCOUNT</p><h2 id="auth-heading">{registering ? 'Join Bakie Courier' : 'Welcome back'}</h2></div>
        <button className="text-button" type="button" onClick={onClose}>Close</button>
      </div>
      <p>Use your existing MyRoad account or create one here.</p>
      <form onSubmit={submit}>
        {registering && <label>Full name<input value={form.full_name} onChange={update('full_name')} autoComplete="name" required /></label>}
        <label>Email<input type="email" value={form.email} onChange={update('email')} autoComplete="email" required /></label>
        {registering && <label>Phone<input type="tel" value={form.phone} onChange={update('phone')} placeholder="+27821234567" autoComplete="tel" required /><small>Use international format, starting with +27.</small></label>}
        <label>Password<input type="password" value={form.password} onChange={update('password')} autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary full" disabled={busy}>{busy ? 'Please wait...' : registering ? 'Create account' : 'Sign in'}</button>
      </form>
      <button className="text-button switch" type="button" onClick={() => { setRegistering(!registering); setError('') }}>
        {registering ? 'Already have an account? Sign in' : 'Need an account? Create one'}
      </button>
    </section>
  )
}

export default function App() {
  const [session, setSession] = useState(client.getSession())
  const [showAuth, setShowAuth] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const [route, setRoute] = useState(getRoute)

  useEffect(() => {
    const onHash = () => {
      const r = getRoute()
      setRoute(r)
      const id = window.location.hash.slice(1)
      if (r.page === 'home' && id && !id.startsWith('/')) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 0)
      else window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => client.subscribe(setSession), [])

  async function logout() {
    setSessionError('')
    try { await client.logout() } catch (err) { setSessionError(err.message) }
  }

  return (
    <>
      <header className="header"><div className="shell header-inner">
        <a className="brand" href="#/"><span className="brand-mark">B</span><span>BAKIE <strong>COURIER</strong></span></a>
        <nav aria-label="Main navigation"><a href="#/">Home</a><a href="#services">Services</a><a href="#/send">Get a quote</a><a href="#/drivers">Drivers</a><a href="#/track">Track</a>{session && <a href="#/parcels">My parcels</a>}
          {session ? <button className="button outline" onClick={logout}>Sign out</button> : <button className="button outline" onClick={() => setShowAuth(true)}>Sign in</button>}
        </nav>
      </div></header>
      <main id="home">
        {sessionError && <p className="error shell" role="alert">{sessionError}</p>}
        {route.page === 'send' ? <Send session={session} openAuth={() => setShowAuth(true)} />
          : route.page === 'track' ? <Track waybill={route.waybill} />
          : route.page === 'drivers' ? <Drivers />
          : route.page === 'parcels' ? <MyParcels session={session} openAuth={() => setShowAuth(true)} />
          : <Home session={session} openAuth={() => setShowAuth(true)} />}
      </main>
      <footer className="shell footer"><span>BAKIE COURIER</span><span>Part of the MyRoad network · Load and Ride</span></footer>
      {showAuth && <div className="overlay" onClick={() => setShowAuth(false)}><div onClick={(event) => event.stopPropagation()}><AuthForm onClose={() => setShowAuth(false)} /></div></div>}
    </>
  )
}
