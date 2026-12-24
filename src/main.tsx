/**
 * ==========================================================================================
 *  MAIN: the app's starting point; loads the font and styles, then shows the app
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. the font (Inter) and the style sheets load first
 *   2. {@link AppThemeProvider}: the colours and fonts for every page
 *   3. {@link AuthProvider} / {@link RolesProvider}: who is signed in and what they may do
 *   4. {@link App}: the pages
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// the app font: Inter, clear figures for tables (Mona Sans, Geist and Source Sans 3 are still installed to switch back:
// '@fontsource-variable/mona-sans/wdth.css', '@fontsource-variable/geist/index.css', '@fontsource-variable/source-sans-3/index.css')
import '@fontsource-variable/inter/index.css'
import './index.css'
import '@mantine/core/styles.layer.css'
import '@mantine/dates/styles.layer.css'
import '@mantine/notifications/styles.layer.css'
import 'mantine-datatable/styles.layer.css'
import '@mantine/spotlight/styles.layer.css'
import App from './App.tsx'

import { AuthProvider } from './auth/authContext.tsx'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { queryClient } from './api/queryClient'

import { AppThemeProvider } from './theme/appThemeProvider'
import { RolesProvider } from './pages/company/administration/roles/rolesProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <RolesProvider>
              <App />
            </RolesProvider>
          </AuthProvider>
        </BrowserRouter>
        {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
      </QueryClientProvider>
    </AppThemeProvider>
  </StrictMode>
)