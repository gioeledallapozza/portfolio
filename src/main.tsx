// src/main.tsx
// First: every module after it, and three in <product-3d>, may already yield.
import './yield'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/chakra-petch/latin-600.css'
import '@fontsource/geist-mono/latin-400.css'
import './styles/base.css'
import './loader/loader'
import { addPhase } from './loader/phases'
import { App } from './App'

// Entry point: self-hosted fonts (N-11), the loader and the page; tokens.css is linked by index.html.

// `?debug`: the diagnostics panel, in production too, for phones without a console (N-12).
if (new URLSearchParams(window.location.search).has('debug')) void import('./debug/panel')

// The page is shown only with both fonts in, so no text swaps font under the user's eyes (F-05).
const root = getComputedStyle(document.documentElement)
const fonts = addPhase('fonts', 1)
void Promise.allSettled([
  document.fonts.load(`600 1em ${root.getPropertyValue('--font-display')}`),
  document.fonts.load(`1em ${root.getPropertyValue('--font-body')}`),
]).then(() => fonts.report(1))

// Development only: `?configure-test` opens the configurator test over the page (S-10a).
const ConfigureTest =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('configure-test')
    ? lazy(() => import('./configure/ConfigureTest'))
    : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {ConfigureTest && (
      <Suspense fallback={null}>
        <ConfigureTest />
      </Suspense>
    )}
  </StrictMode>,
)
