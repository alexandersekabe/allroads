import { useEffect, useState } from 'react'
import { VEHICLES } from '@allroads/shared'
import { get } from './api.js'
import { authed, updateUser } from './session.js'

// Registering a vehicle is what makes a user a driver or owner: step 1 captures the vehicle, step 2 is the registration payment.
export default function RegisterVehicle({ kind, onDone }) {
  const owner = kind === 'owner'
  const [step, setStep] = useState(1)
  const [fee, setFee] = useState({ amount: 0, symbol: 'R' })
  const [f, setF] = useState({ vehicle_type: 'taxi', vehicle_details: '', license_plate: '', capacity: owner ? '15' : '4', payment_interval: 'monthly' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => { get('/registration-fee').then(setFee).catch(() => {}) }, [])

  const next = (e) => {
    e.preventDefault()
    setError('')
    setStep(2)
  }

  const pay = async () => {
    setBusy(true)
    setError('')
    try {
      if (owner) {
        await authed('POST', '/owner/enroll', { vehicle_type: f.vehicle_type, make: f.vehicle_details, license_plate: f.license_plate, capacity: f.capacity, payment_accepted: true })
      } else {
        await authed('POST', '/drivers/register-subscription', { ...f, payment_accepted: true })
      }
      // The role was just added on the server; refresh it so menus and dashboards update.
      const me = await authed('GET', '/auth/me')
      await updateUser({ roles: me.roles })
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
      if (err.status === 409 || err.status === 400) setStep(1)
    }
  }

  const price = `${fee.symbol} ${Number(fee.amount).toFixed(2)}`

  if (step === 2) {
    return (
      <div className="auth-form">
        <p className="section-kicker">STEP 2 OF 2 · PAYMENT</p>
        <div className="card pay-summary">
          <p><strong>{owner ? 'Fleet owner' : 'Driver'} registration</strong></p>
          <p className="muted">{f.vehicle_details || 'Vehicle'} · {f.license_plate.toUpperCase()}</p>
          <p className="pay-total">{price}</p>
        </div>
        <p className="muted small">After payment your account becomes a {owner ? 'fleet owner' : 'driver'} account and your dashboard opens.</p>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={pay} disabled={busy}>{busy ? 'Processing…' : `Pay ${price} and continue`}</button>
          <button type="button" className="btn btn-ghost" onClick={() => setStep(1)} disabled={busy}>Back</button>
        </div>
      </div>
    )
  }

  return (
    <form className="auth-form" onSubmit={next}>
      <p className="section-kicker">STEP 1 OF 2 · YOUR VEHICLE</p>
      <p className="page-sub">
        {owner
          ? 'Register your first vehicle to become a fleet owner. You can add more once you are in.'
          : 'Register your vehicle to become a driver and publish trips. A vehicle is required.'}
      </p>
      <label>Vehicle type
        <select value={f.vehicle_type} onChange={set('vehicle_type')}>
          {VEHICLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label>Vehicle make / model
        <input value={f.vehicle_details} onChange={set('vehicle_details')} placeholder="e.g. Toyota Quantum" required />
      </label>
      <label>License plate
        <input value={f.license_plate} onChange={set('license_plate')} required />
      </label>
      <label>Seats / capacity
        <input type="number" min="1" value={f.capacity} onChange={set('capacity')} required />
      </label>
      {!owner && (
        <label>Membership
          <select value={f.payment_interval} onChange={set('payment_interval')}>
            <option value="monthly">Monthly (30 days)</option>
            <option value="yearly">Yearly (365 days)</option>
          </select>
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn">Continue to payment</button>
    </form>
  )
}
