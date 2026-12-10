import { useState } from 'react'
import { login, register } from './session.js'

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (isRegister) await register({ ...form, country_iso2: 'ZA' })
      else await login(form.email, form.password)
      window.location.hash = '#/inbox'
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container section auth">
      <h1 className="page-title">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
      <p className="page-sub">{isRegister ? 'Join MyRoad to book and track trips.' : 'Log in to continue.'}</p>

      <form className="auth-form" onSubmit={submit}>
        {isRegister && (
          <label>Full name
            <input value={form.full_name} onChange={set('full_name')} required autoComplete="name" />
          </label>
        )}
        <label>Email
          <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        </label>
        {isRegister && (
          <label>Phone (international format)
            <input type="tel" value={form.phone} onChange={set('phone')} placeholder="+27821234567" required autoComplete="tel" />
          </label>
        )}
        <label>Password
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            minLength={isRegister ? 8 : undefined}
            required
            autoComplete={isRegister ? 'new-password' : 'current-password'}
          />
          {isRegister && <small>At least 8 characters.</small>}
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Register' : 'Log in'}</button>
        <p className="auth-switch">
          {isRegister
            ? <>Already have an account? <a href="#/login">Log in</a></>
            : <>New to MyRoad? <a href="#/register">Create an account</a></>}
        </p>
      </form>
    </div>
  )
}
