// Propietària: Laia. Àlies @/ encara pendent.
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

// El navegador (també el del mòbil) crida rutes relatives /api/... al servidor de Vite,
// i Vite les reenvia al backend local. Així no hi ha CORS ni cal saber la IP del backend.
// RODI_API_TARGET permet apuntar a un altre backend (p. ex. el d'un worktree en un altre port).
const apiProxy = (target: string) => ({
  '/api': {
    target,
    changeOrigin: true,
  },
})

const certPath = fileURLToPath(new URL('./.cert/mobile-cert.pem', import.meta.url))
const keyPath = fileURLToPath(new URL('./.cert/mobile-key.pem', import.meta.url))
const hasLocalMobileCertificate = existsSync(certPath) && existsSync(keyPath)

// Alternativa sense avís de certificat: `tailscale serve` dona HTTPS vàlid dins de la tailnet
// (https://<màquina>.<tailnet>.ts.net) i reenvia a aquest servidor; cal acceptar aquests noms.
const allowedHosts = ['.ts.net']

// `npm run dev:mobile` serveix per HTTPS. Si existeix el certificat local generat amb
// mkcert, Vite l'utilitza perquè l'iPhone el pugui confiar i perquè inclogui la IP del
// hotspot com a SAN. El certificat bàsic només és un fallback per a altres entorns.
export default defineConfig(({ mode }) => {
  const useLocalMobileCertificate = mode === 'mobile' && hasLocalMobileCertificate
  const apiTarget = loadEnv(mode, '.', 'RODI_').RODI_API_TARGET || 'http://127.0.0.1:8000'

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(mode === 'mobile' && !useLocalMobileCertificate ? [basicSsl()] : []),
    ],
    build: {
      // The service worker reads this list once during installation so the
      // complete Vite shell (including lazy chunks and fonts) works offline.
      manifest: true,
    },
    server: {
      host: true, // accessible des del mòbil a la mateixa xarxa
      allowedHosts,
      https: useLocalMobileCertificate
        ? {
            cert: readFileSync(certPath),
            key: readFileSync(keyPath),
          }
        : undefined,
      proxy: apiProxy(apiTarget),
    },
    preview: {
      host: true,
      allowedHosts,
      proxy: apiProxy(apiTarget),
    },
  }
})
