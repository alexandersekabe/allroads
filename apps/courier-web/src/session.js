import { createClient } from '@allroads/shared'

const client = createClient({
  baseUrl: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  device: 'bakie-web',
  storage: {
    get: (key) => localStorage.getItem(`bakie.${key}`),
    set: (key, value) => localStorage.setItem(`bakie.${key}`, value),
    remove: (key) => localStorage.removeItem(`bakie.${key}`),
  },
})

export default client
