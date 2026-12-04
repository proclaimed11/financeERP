import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // in development the real API calls (/api/v1/...) are forwarded to the Finance ERP backend, so the
      // browser never hits CORS. On the live site nginx does the same job. Other /api calls never reach
      // the network: src/api/client.ts answers them from the in-browser demo backend.
      '/api/v1': {
        target: 'http://63.182.34.231',
        changeOrigin: true,
      },
    },
  },
})