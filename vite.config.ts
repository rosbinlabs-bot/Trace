import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: an app-code deploy no longer invalidates the (large, rarely changing)
        // React / Supabase / router bundles in users' browser cache or the service-worker cache.
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 20 },
            { name: 'vendor-router', test: /node_modules[\\/](react-router|react-router-dom|@remix-run)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
})
