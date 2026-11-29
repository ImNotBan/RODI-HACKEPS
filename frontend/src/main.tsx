// Esquelet mínim. Propietària: Laia (router definitiu, estat, serveis).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouter } from './app/router'
import { registerPwa } from './pwa/register'
import './styles/index.css'

registerPwa()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)
