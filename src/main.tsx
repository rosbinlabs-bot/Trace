import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerServiceWorker, initInstallCapture } from './pwa'
import { initBentoHover } from './bentoHover'

// PWA: capture the browser's install prompt as early as possible and register the service worker.
initInstallCapture()
registerServiceWorker()
initBentoHover()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
