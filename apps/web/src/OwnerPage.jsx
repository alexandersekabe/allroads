import { useCallback, useEffect, useState } from 'react'
import { EXPENSE_CATEGORIES as CATEGORIES, EXPENSE_CATEGORY_LABELS as CAT, VEHICLES, currentTaxYear, money, taxYearLabel } from '@allroads/shared'
import { authed, download } from './session.js'
import RegisterVehicle from './RegisterVehicle.jsx'

const today = () => new Date().toISOString().slice(0, 10)

function AddVehicle({ onAdded, onCancel }) {
  const [f, setF] = useState({ vehicle_type: 'taxi', make: '', license_plate: '', capacity: '15', driver_email: '', purchase_price: '', purchase_date: '', wear_tear_years: '5', odometer_km: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await authed('POST', '/owner/vehicles', { ...f, driver_email: f.driver_email.trim() || undefined })
      onAdded()
    } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Register a vehicle">
      <form className="modal auth-form owner-form" onSubmit={submit}>
        <h2>Register a vehicle</h2>
        <p className="muted small">Add each taxi, bus or bakkie you own. The purchase details let MyRoad estimate wear and tear for tax.</p>
        <div className="two">
          <label>Type<select value={f.vehicle_type} onChange={set('vehicle_type')}>{VEHICLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label>Make / model<input value={f.make} onChange={set('make')} placeholder="Toyota Quantum" /></label>
          <label>License plate<input value={f.license_plate} onChange={set('license_plate')} required /></label>
          <label>Seats<input type="number" min="1" value={f.capacity} onChange={set('capacity')} /></label>
          <label>Purchase price (R)<input type="number" min="0" step="0.01" value={f.purchase_price} onChange={set('purchase_price')} /></label>
          <label>Purchase date<input type="date" value={f.purchase_date} onChange={set('purchase_date')} /></label>
          <label>Wear-and-tear life (years)<input type="number" min="1" max="20" value={f.wear_tear_years} onChange={set('wear_tear_years')} /></label>
          <label>Current odometer (km)<input type="number" min="0" value={f.odometer_km} onChange={set('odometer_km')} /></label>
        </div>
        <label>Driver email (blank = you drive it)<input type="email" value={f.driver_email} onChange={set('driver_email')} /></label>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Register vehicle'}</button>
          {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </div>
  )
}

function AddExpense({ vehicles, onAdded }) {
  const [f, setF] = useState({ vehicle_id: '', category: 'fuel', amount: '', incurred_on: today(), description: '', tax_deductible: true })
  const [error, setError] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await authed('POST', '/owner/expenses', { ...f, vehicle_id: f.vehicle_id || undefined, amount: Number(f.amount) })
      setF({ ...f, amount: '', description: '' })
      onAdded()
    } catch (err) { setError(err.message) }
  }
  return (
    <form className="auth-form owner-form" onSubmit={submit}>
      <div className="two">
        <label>Vehicle
          <select value={f.vehicle_id} onChange={set('vehicle_id')}>
            <option value="">General (whole fleet)</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.license_plate}</option>)}
          </select>
        </label>
        <label>Category<select value={f.category} onChange={set('category')}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>Amount (R)<input type="number" min="0.01" step="0.01" value={f.amount} onChange={set('amount')} required /></label>
        <label>Date<input type="date" value={f.incurred_on} onChange={set('incurred_on')} required /></label>
      </div>
      <label>Description<input value={f.description} onChange={set('description')} placeholder="e.g. Engine service, slip no. 4471" /></label>
      <label className="check">
        <input type="checkbox" checked={f.tax_deductible} onChange={(e) => setF({ ...f, tax_deductible: e.target.checked })} />
        Business expense (claimable) — untick for personal costs
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-sm">Add expense</button>
    </form>
  )
}

export default function OwnerPage() {
  const [state, setState] = useState('loading') // loading | enroll | ready | error
  const [year, setYear] = useState(currentTaxYear)
  const [summary, setSummary] = useState(null)
  const [vehicles, setVehicles] = useState([])
  const [expenses, setExpenses] = useState([])
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)

  const load = useCallback(async () => {
    try {
      const [s, v, e] = await Promise.all([
        authed('GET', `/owner/summary?year=${year}`),
        authed('GET', '/owner/vehicles'),
        authed('GET', `/owner/expenses?year=${year}`),
      ])
      setSummary(s); setVehicles(v); setExpenses(e); setError(''); setState('ready')
    } catch (err) {
      if (err.status === 403) setState('enroll')
      else { setError(err.message); setState('error') }
    }
  }, [year])

  useEffect(() => { load() }, [load])

  const remove = async (id) => {
    if (!window.confirm('Delete this expense?')) return
    try { await authed('DELETE', `/owner/expenses/${id}`); load() } catch (e) { setError(e.message) }
  }

  const logOdometer = async (id) => {
    const km = window.prompt('Current odometer reading (km)?')
    if (km === null || !km.trim()) return
    try { await authed('POST', `/owner/vehicles/${id}/odometer`, { reading_km: Number(km) }); load() } catch (e) { setError(e.message) }
  }

  const exportCsv = () => download(`/owner/export.csv?year=${year}`, `myroad-${year}-${year + 1}.csv`).catch((e) => setError(e.message))

  if (state === 'loading') return <div className="container section"><p>Loading…</p></div>
  if (state === 'error') return <div className="container section"><p className="error">{error}</p></div>
  if (state === 'enroll') return <div className="container section"><h1 className="page-title">Fleet owner</h1><div className="auth"><RegisterVehicle kind="owner" onDone={load} /></div></div>

  const t = summary.totals
  const years = [currentTaxYear(), currentTaxYear() - 1, currentTaxYear() - 2]

  return (
    <div className="container section">
      <h1 className="page-title">Fleet &amp; tax dashboard</h1>
      <div className="owner-bar">
        <label>Tax year
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{taxYearLabel(y)}</option>)}
          </select>
        </label>
        <button className="btn btn-sm" onClick={() => setShowAdd(true)}>+ Register vehicle</button>
        <button className="btn btn-sm btn-ghost" onClick={exportCsv}>Export CSV for accountant</button>
      </div>
      {(showAdd || vehicles.length === 0) && (
        <AddVehicle onAdded={() => { setShowAdd(false); load() }} onCancel={vehicles.length ? () => setShowAdd(false) : undefined} />
      )}
      {error && <p className="error">{error}</p>}

      <div className="stat-row">
        <div className="stat-card"><span>Vehicles</span><strong>{summary.vehicles.length}</strong></div>
        <div className="stat-card"><span>Trips · passengers</span><strong>{t.trips} · {t.passengers}</strong></div>
        <div className="stat-card"><span>Kilometres travelled</span><strong>{Math.round(t.km).toLocaleString()} km</strong></div>
        <div className="stat-card"><span>Income (MyRoad trips)</span><strong>{money(t.income)}</strong></div>
        <div className="stat-card"><span>Total expenses</span><strong>{money(t.expenses)}</strong></div>
        <div className="stat-card"><span>Claimable expenses</span><strong>{money(t.deductible)}</strong></div>
        <div className="stat-card"><span>Wear and tear (estimate)</span><strong>{money(t.wear_and_tear)}</strong></div>
        <div className="stat-card hl"><span>Taxable profit (income − claimable − wear and tear)</span><strong>{money(t.taxable_profit)}</strong></div>
      </div>

      {summary.missing_categories.length > 0 && (
        <div className="tip">
          <strong>Possible missed deductions.</strong> You haven't logged anything this tax year for:{' '}
          {summary.missing_categories.map((c) => CAT[c]).join(', ')}. Every business cost you record lowers your taxable profit,
          so capture slips and invoices as you go.
        </div>
      )}

      <h2>Vehicles</h2>
      <div className="table-wrap">
        <table className="otable">
          <thead><tr><th>Vehicle</th><th>Driver</th><th>Trips</th><th>Passengers</th><th>Km</th><th>Income</th><th>Expenses</th><th>Wear &amp; tear</th><th>Cost / km</th><th>Profit</th><th /></tr></thead>
          <tbody>
            {summary.vehicles.map((v) => (
              <tr key={v.id}>
                <td>{v.license_plate}<small>{v.make}</small></td>
                <td>{v.driver_name || '—'}</td>
                <td>{v.trips}</td><td>{v.passengers}</td>
                <td>{v.km ? Math.round(v.km).toLocaleString() : '—'}</td>
                <td>{money(v.income)}</td><td>{money(v.expenses)}</td>
                <td>{v.purchase_price ? money(v.wear_and_tear) : <small>add purchase price</small>}</td>
                <td>{v.cost_per_km === null ? '—' : money(v.cost_per_km)}</td>
                <td className={v.profit < 0 ? 'neg' : ''}>{money(v.profit)}</td>
                <td><button className="btn btn-sm btn-ghost" onClick={() => logOdometer(v.id)}>Odometer</button></td>
              </tr>
            ))}
            {summary.unallocated.expenses > 0 && (
              <tr><td>General (fleet)</td><td>—</td><td /><td /><td /><td /><td>{money(summary.unallocated.expenses)}</td><td /><td /><td className="neg">{money(-summary.unallocated.expenses)}</td><td /></tr>
            )}
            {summary.vehicles.length === 0 && <tr><td colSpan="11" className="muted">No vehicles yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Income counts only trips marked completed with the passengers carried (price × passengers). Kilometres come from odometer
        readings, or from the distances drivers enter when completing trips. Wear and tear is a straight-line estimate over the
        life you set (default 5 years) from the purchase date. Figures are a record-keeping aid for you and your accountant, not
        tax advice; confirm the allowance and what is claimable with a registered tax practitioner.
      </p>
      <h2>Log an expense</h2>
      <AddExpense vehicles={vehicles} onAdded={load} />

      {summary.by_category.length > 0 && (
        <>
          <h2>Expenses by category</h2>
          <div className="table-wrap">
            <table className="otable">
              <thead><tr><th>Category</th><th>Total</th><th>Claimable</th></tr></thead>
              <tbody>{summary.by_category.map((c) => <tr key={c.category}><td>{CAT[c.category]}</td><td>{money(c.total)}</td><td>{money(c.deductible)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}

      <h2>Expense log</h2>
      <div className="table-wrap">
        <table className="otable">
          <thead><tr><th>Date</th><th>Vehicle</th><th>Category</th><th>Description</th><th>Amount</th><th /></tr></thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id}>
                <td>{e.incurred_on}</td><td>{e.license_plate || 'General'}</td>
                <td>{CAT[e.category]}{!e.tax_deductible && <small>personal</small>}</td>
                <td>{e.description}</td><td>{money(e.amount)}</td>
                <td><button className="btn btn-sm btn-ghost" onClick={() => remove(e.id)}>Delete</button></td>
              </tr>
            ))}
            {expenses.length === 0 && <tr><td colSpan="6" className="muted">No expenses logged for this tax year.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
