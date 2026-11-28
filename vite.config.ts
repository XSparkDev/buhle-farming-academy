import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/buhle-dashboard/',
  plugins: [react()],
  // Render runs `npm run start` (vite preview); it only answers on these hosts.
  preview: {
    allowedHosts: ['buhle-dashboard.onrender.com', '.onrender.com', 'localhost', '127.0.0.1'],
  },
})
