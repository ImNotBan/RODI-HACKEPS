// Esquelet mínim. Propietària: Laia (router definitiu, estat, serveis).
import { StrictMode, Suspense, lazy } from 'react'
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

// Només en desenvolupament: comprovació de la connexió amb el backend (/dev/api).
// Vite substitueix import.meta.env.DEV per false al build i elimina aquest import.
const DevApiCheckPage = import.meta.env.DEV ? lazy(() => import('./pages/DevApiCheckPage')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {DevApiCheckPage && (
          <Route
            path="/dev/api"
            element={
              <Suspense fallback={null}>
                <DevApiCheckPage />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<Placeholder />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
