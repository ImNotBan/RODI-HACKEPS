// Esquelet mínim. Propietària: Laia (àlies @/, HTTPS local i proxy /api pendents).
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
