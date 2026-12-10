import { useState } from 'react'
import { savePhoto } from './photo.js'

export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

// Round profile picture; with `editable` it also offers a change-photo button.
export default function Avatar({ user, size = 96, editable = false }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try { await savePhoto(file) } catch (err) { setError(err.message) }
    setBusy(false)
  }

  return (
    <div className="avatar-wrap">
      <div className="avatar" style={{ width: size, height: size, fontSize: size / 2.6 }}>
        {user.photo_url ? <img src={user.photo_url} alt={user.full_name} /> : initials(user.full_name)}
      </div>
      {editable && (
        <label className="avatar-edit">
          {busy ? 'Saving…' : user.photo_url ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/*" onChange={pick} hidden />
        </label>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
