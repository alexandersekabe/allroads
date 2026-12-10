import { useEffect, useState } from 'react'
import PublishedTrips from './PublishedTrips.jsx'
import { get } from './api.js'

export default function AreasPage() {
  const [countries, setCountries] = useState([])
  const [iso2, setIso2] = useState('ZA')
  const [trail, setTrail] = useState([]) // drilled-down areas, top level first
  const [items, setItems] = useState([])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const country = countries.find((c) => c.iso2 === iso2)
  const parent = trail[trail.length - 1]

  useEffect(() => {
    get('/countries').then(setCountries).catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    setLoading(true)
    setError('')
    get(`/countries/${iso2}/areas${parent ? `?parent_id=${parent.id}` : ''}`)
      .then(setItems)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [iso2, parent])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults(null)
      return
    }
    const t = setTimeout(() => {
      get(`/areas/search?q=${encodeURIComponent(q)}&country=${iso2}`)
        .then(setResults)
        .catch((e) => setError(e.message))
    }, 250)
    return () => clearTimeout(t)
  }, [query, iso2])

  const changeCountry = (v) => {
    setIso2(v)
    setTrail([])
    setQuery('')
  }

  const list = results ?? items

  return (
    <div className="container section">
      <h1 className="page-title">Areas</h1>
      <p className="page-sub">Browse where MyRoad operates, from country down to suburbs, townships and villages.</p>

      <div className="toolbar">
        <select value={iso2} onChange={(e) => changeCountry(e.target.value)} aria-label="Country">
          {countries.map((c) => (
            <option key={c.iso2} value={c.iso2}>{c.flag_emoji} {c.name}</option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search suburbs, townships, cities…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search areas"
        />
      </div>

      {country && (
        <div className="country-bar">
          <span className="flag">{country.flag_emoji}</span>
          <strong>{country.name}</strong>
          <span>Currency: {country.currency_name} ({country.currency_code}, {country.currency_symbol})</span>
          <span>Dial code: {country.dial_code}</span>
        </div>
      )}

      {!results && (
        <div className="crumbs">
          <button type="button" onClick={() => setTrail([])} disabled={!trail.length}>{country?.name || 'Country'}</button>
          {trail.map((a, i) => (
            <span key={a.id}>
              {' / '}
              <button type="button" onClick={() => setTrail(trail.slice(0, i + 1))} disabled={i === trail.length - 1}>{a.name}</button>
            </span>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}
      {loading && !results && <p>Loading…</p>}
      {results && <p className="muted">{results.length} result{results.length === 1 ? '' : 's'} for “{query.trim()}”</p>}

      <div className="grid">
        {list.map((a) => (
          <button
            key={a.id}
            type="button"
            className="card area"
            onClick={() => {
              if (results) {
                setQuery('')
                setTrail([a])
              } else {
                setTrail([...trail, a])
              }
            }}
          >
            <div>
              <h3>{a.name}</h3>
              <p>{a.type}{a.parent_name ? ` · ${a.parent_name}` : ''}</p>
              {a.lat != null && <span className="coords">{a.lat.toFixed(3)}, {a.lng.toFixed(3)}</span>}
            </div>
          </button>
        ))}
      </div>

      {!loading && !error && list.length === 0 && (
        <p className="muted">{results ? 'No areas match your search.' : 'No areas under this level yet.'}</p>
      )}

      <PublishedTrips country={iso2} />
    </div>
  )
}
