// Propietària: Laia. Àlies @/ i HTTPS local encara pendents.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// El navegador (també el del mòbil) crida rutes relatives /api/... al servidor de Vite,
// i Vite les reenvia al backend local. Així no hi ha CORS ni cal saber la IP del backend.
const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:8000',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // accessible des del mòbil a la mateixa xarxa
    proxy: apiProxy,
  },
  preview: {
    host: true,
    proxy: apiProxy,
  },
})
