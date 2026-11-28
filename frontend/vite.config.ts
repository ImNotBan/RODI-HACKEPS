// Propietària: Laia. Àlies @/ encara pendent.
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// El navegador (també el del mòbil) crida rutes relatives /api/... al servidor de Vite,
// i Vite les reenvia al backend local. Així no hi ha CORS ni cal saber la IP del backend.
// RODI_API_TARGET permet apuntar a un altre backend (p. ex. el d'un worktree en un altre port).
const apiProxy = (target: string) => ({
  '/api': {
    target,
    changeOrigin: true,
  },
})

// `npm run dev:mobile` (mode "mobile") serveix per HTTPS amb un certificat autosignat:
// el mòbil necessita un context segur per obrir la càmera. La primera vegada cal acceptar
// l'avís de certificat al navegador del mòbil. `npm run dev` continua en HTTP.
// Alternativa sense avís de certificat: `tailscale serve` dona HTTPS vàlid dins de la tailnet
// (https://<màquina>.<tailnet>.ts.net) i reenvia a aquest servidor; cal acceptar aquests noms.
const allowedHosts = ['.ts.net']

export default defineConfig(({ mode }) => {
  const apiTarget = loadEnv(mode, '.', 'RODI_').RODI_API_TARGET || 'http://127.0.0.1:8000'
  return {
    plugins: [react(), tailwindcss(), ...(mode === 'mobile' ? [basicSsl()] : [])],
    server: {
      host: true, // accessible des del mòbil a la mateixa xarxa
      allowedHosts,
      proxy: apiProxy(apiTarget),
    },
    preview: {
      host: true,
      allowedHosts,
      proxy: apiProxy(apiTarget),
    },
  }
})
