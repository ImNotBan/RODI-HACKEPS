// Propietària: Laia. Àlies @/ encara pendent.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// El navegador (també el del mòbil) crida rutes relatives /api/... al servidor de Vite,
// i Vite les reenvia al backend local. Així no hi ha CORS ni cal saber la IP del backend.
const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:8000',
    changeOrigin: true,
  },
}

// `npm run dev:mobile` (mode "mobile") serveix per HTTPS amb un certificat autosignat:
// el mòbil necessita un context segur per obrir la càmera. La primera vegada cal acceptar
// l'avís de certificat al navegador del mòbil. `npm run dev` continua en HTTP.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'mobile' ? [basicSsl()] : [])],
  server: {
    host: true, // accessible des del mòbil a la mateixa xarxa
    proxy: apiProxy,
  },
  preview: {
    host: true,
    proxy: apiProxy,
  },
}))
