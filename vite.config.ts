import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Local dev: vite serves the app, the Hono server (npm run dev:api)
    // answers /api on 3000. In production one server does both.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
