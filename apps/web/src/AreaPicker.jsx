import { useEffect, useState } from 'react'
import { get } from './api.js'

// Type-ahead picker backed by /areas/search. Calls onChange(area | null).
export default function AreaPicker({ label, country, value, onChange }) {
  const [text, setText] = useState('')
  const [options, setOptions] = useState([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const q = text.trim()
    if (q.length === 1) return
    const t = setTimeout(() => {
      get(`/areas/search?q=${encodeURIComponent(q)}&type=city${country ? `&country=${country}` : ''}&limit=50`)
        .then(setOptions)
        .catch(() => setOptions([]))
    }, q ? 200 : 0)
    return () => clearTimeout(t)
  }, [text, open, country])

  const pick = (a) => {
    onChange(a)
    setText(a.name)
    setOpen(false)
  }

  return (
    <label className="picker">
      <span>{label}</span>
      <input
        value={text}
        placeholder="Any area"
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          if (value) onChange(null)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && options.length > 0 && (
        <ul className="picker-list">
          {options.map((a) => (
            <li key={a.id}>
              <button type="button" onMouseDown={() => pick(a)}>
                {a.name} <small>{a.type}{a.parent_name ? ` · ${a.parent_name}` : ''}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  )
}
