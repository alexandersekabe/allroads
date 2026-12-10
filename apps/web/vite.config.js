import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The shared package lives outside apps/web.
  server: { fs: { allow: ['../..'] } },
})
