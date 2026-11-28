/**
 * PROVISIONAL · router mínim perquè el prototip visual sigui navegable.
 * Propietària definitiva: Laia (càrrega diferida, persistència del pas, etc.).
 */
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ROUTES } from './routes'
import { StartPage } from '../pages/StartPage'
import { VehiclePage } from '../pages/VehiclePage'
import { TiresPage } from '../pages/TiresPage'
import { CapturePage } from '../pages/CapturePage'
import { ExteriorPage } from '../pages/ExteriorPage'
import { ReviewPage } from '../pages/ReviewPage'
import { ReportPage } from '../pages/ReportPage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={ROUTES.start} element={<StartPage />} />
        <Route path={ROUTES.vehicle} element={<VehiclePage />} />
        <Route path={ROUTES.tires} element={<TiresPage />} />
        <Route path={ROUTES.capture} element={<CapturePage />} />
        <Route path={ROUTES.exterior} element={<ExteriorPage />} />
        <Route path={ROUTES.review} element={<ReviewPage />} />
        <Route path={ROUTES.report} element={<ReportPage />} />
        <Route path="*" element={<Navigate to={ROUTES.start} replace />} />
      </Routes>
    </BrowserRouter>
  )
}
