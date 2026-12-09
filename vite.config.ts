/**
 * ==========================================================================================
 *  VITE CONFIG: how the app is built and served on this computer during development
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link BACKEND}: the address of the real Finance ERP backend
 *   2. The dev server forwards every /api/v1 call there (the proxy), so the browser never hits CORS
 *   3. {@link dropOrigin}: before forwarding, it removes the browser's address, so sign-in works on any port
 *      (5173, 5174...), not only the one the backend allows
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// #region Proxy

/** The real Finance ERP backend. */
const BACKEND = 'http://63.182.34.231'

/** Removes the browser's address (Origin) from forwarded calls: the backend refuses ports it does not know. */
const dropOrigin: ProxyOptions['configure'] = (proxy) => {
  proxy.on('proxyReq', (req) => req.removeHeader('origin'))
}

// #endregion

// #region Config

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // in development the real API calls (/api/v1/...) are forwarded to the Finance ERP backend, so the
      // browser never hits CORS. On the live site nginx does the same job. Other /api calls never reach
      // the network: src/api/client.ts answers them from the in-browser demo backend.
      '/api/v1': {
        target: BACKEND,
        changeOrigin: true,
        configure: dropOrigin,
      },
    },
  },
})

// #endregion
