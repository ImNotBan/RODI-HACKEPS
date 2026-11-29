/**
 * Rutes de l'app (app/routes.ts). Les pàgines es carreguen totes d'entrada perquè són lleugeres;
 * el que pesa (l'escena 3D) ja es carrega a part dins de VehicleViewer.
 * El pas on és la inspecció no es desa a la ruta: es dedueix de l'estat (sessionStorage),
 * i la roda en captura viatja com a ?roda= perquè sobrevisqui a un refresc.
 */
import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ROUTES } from './routes'
import { useApplyTheme } from '../hooks/useTheme'
import '../styles/theme-light.css'
import { StartPage } from '../pages/StartPage'
import { VehiclePage } from '../pages/VehiclePage'
import { TiresPage } from '../pages/TiresPage'
import { CapturePage } from '../pages/CapturePage'
import { ExteriorPage } from '../pages/ExteriorPage'
import { ReviewPage } from '../pages/ReviewPage'
import { ReportPage } from '../pages/ReportPage'
import { AnalysisToasts } from './AnalysisToasts'

// Només en desenvolupament: comprovació de la connexió amb el backend (/dev/api).
// Vite substitueix import.meta.env.DEV per false al build i elimina aquest import.
const DevApiCheckPage = import.meta.env.DEV ? lazy(() => import('../pages/DevApiCheckPage')) : null

export function AppRouter() {
  useApplyTheme()
  return (
    <BrowserRouter>
      <AnalysisToasts />
      <Routes>
        <Route path={ROUTES.start} element={<StartPage />} />
        <Route path={ROUTES.vehicle} element={<VehiclePage />} />
        <Route path={ROUTES.tires} element={<TiresPage />} />
        <Route path={ROUTES.capture} element={<CapturePage />} />
        <Route path={ROUTES.exterior} element={<ExteriorPage />} />
        <Route path={ROUTES.review} element={<ReviewPage />} />
        <Route path={ROUTES.report} element={<ReportPage />} />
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
        <Route path="*" element={<Navigate to={ROUTES.start} replace />} />
      </Routes>
    </BrowserRouter>
  )
}
