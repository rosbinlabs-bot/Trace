import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './ErrorBoundary'
import SaveStatusBanner from './SaveStatusBanner'
import { initErrorLog } from './errorLog'
import { registerServiceWorker, initInstallCapture } from './pwa'
import { initBentoHover } from './bentoHover'

// After a new deploy, an already-open tab can ask for a lazy chunk/stylesheet whose hashed file no longer exists,
// which leaves the page stuck on the unstyled loading logo. Reload once to pick up the new build (guarded so it can't loop).
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('trace-preload-reload')) return;
    sessionStorage.setItem('trace-preload-reload', '1');
    e.preventDefault();
    window.location.reload();
  } catch { /* storage blocked: leave the page as is */ }
});
setTimeout(() => { try { sessionStorage.removeItem('trace-preload-reload'); } catch { /* ignore */ } }, 10000);

// PWA: capture the browser's install prompt as early as possible and register the service worker.
initInstallCapture()
registerServiceWorker()
initBentoHover()
initErrorLog()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
    <SaveStatusBanner />
  </StrictMode>,
)
