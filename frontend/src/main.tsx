// Esquelet mínim. Propietària: Laia (router definitiu, estat, serveis).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { CarFront } from 'lucide-react'
import './styles/index.css'

// Pantalla provisional perquè el build i el router es puguin comprovar.
function Placeholder() {
  return (
    <main className="grid min-h-dvh place-items-center bg-neutral-950 p-6 text-neutral-100">
      <p className="flex items-center gap-2 text-lg font-semibold">
        <CarFront aria-hidden className="size-6" />
        Rodi Vision
      </p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<Placeholder />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
