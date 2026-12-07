import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        /* The React runtime changes far less often than the app, so it stays in
           its own long-lived file. Firebase is deliberately NOT grouped: a manual
           group would pull Firestore's shared internals into one chunk with Auth,
           and the whole thing would be preloaded on first paint again. Left to the
           dynamic import in `src/data/firestore.ts`, Firestore and its exclusive
           dependencies form an async chunk that only loads on the first read. */
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
})
