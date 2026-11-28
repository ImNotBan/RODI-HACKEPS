/**
 * NOMÉS DESENVOLUPAMENT (/dev/api). No entra al build de producció: app/router.tsx la carrega
 * amb `import.meta.env.DEV ? lazy(...) : null`, i Vite elimina l'import al build.
 *
 * Comprova la connexió real app → proxy de Vite → backend (/api/health i /api/mock/inspection)
 * i, des del mòbil, la càmera + POST /api/analyze/sidewall.
 */

import { useEffect } from 'react'
import { usePhotoCapture } from '../hooks/usePhotoCapture'
import { useProcessing } from '../hooks/useProcessing'
import type { HealthResponse, InspectionResult, SidewallAnalysisResponse } from '../services/api-types'
import { analyzeSidewall, getMockInspection, health } from '../services/inspection.service'
import type { ApiError } from '../services/http/client'

function StatusLine({ label, status, error }: { label: string; status: string; error: ApiError | null }) {
  return (
    <p data-check={label} data-status={status}>
      <strong>{label}</strong>: {status}
      {error && ` · ${error.code}: ${error.message}`}
    </p>
  )
}

export default function DevApiCheckPage() {
  const healthCheck = useProcessing<HealthResponse>()
  const inspectionCheck = useProcessing<InspectionResult>()
  const sidewallCheck = useProcessing<SidewallAnalysisResponse>()
  const { run: runHealth } = healthCheck
  const { run: runInspection } = inspectionCheck

  const photo = usePhotoCapture({
    onSelect: (file) => void sidewallCheck.run((signal) => analyzeSidewall(file, { signal })),
  })

  useEffect(() => {
    void runHealth((signal) => health({ signal }))
    void runInspection((signal) => getMockInspection({ signal }))
  }, [runHealth, runInspection])

  const inspection = inspectionCheck.data

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-neutral-950 p-6 text-neutral-100">
      <h1 className="text-lg font-semibold">Comprovació de l'API (desenvolupament)</h1>

      <section>
        <StatusLine label="health" status={healthCheck.status} error={healthCheck.error} />
        {healthCheck.data && <pre id="health-json">{JSON.stringify(healthCheck.data)}</pre>}
      </section>

      <section>
        <StatusLine label="mock-inspection" status={inspectionCheck.status} error={inspectionCheck.error} />
        {inspection && (
          <pre id="inspection-summary">
            {JSON.stringify(
              {
                mock: inspection.mock,
                inspection_id: inspection.inspection.id,
                tires: inspection.tires.map((tire) => `${tire.position}:${tire.tread.status}`),
                damages: inspection.damages.length,
                overall_status: inspection.report.overall_status,
              },
              null,
              2,
            )}
          </pre>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <StatusLine label="sidewall" status={sidewallCheck.status} error={sidewallCheck.error} />
        <input {...photo.cameraInputProps} />
        <input {...photo.galleryInputProps} />
        <div className="flex gap-2">
          <button type="button" onClick={photo.openCamera} className="rounded-md border px-3 py-2">
            Fer foto
          </button>
          <button type="button" onClick={photo.openGallery} className="rounded-md border px-3 py-2">
            Galeria
          </button>
        </div>
        {photo.error && <p role="alert">{photo.error}</p>}
        {photo.previewUrl && <img src={photo.previewUrl} alt="Foto seleccionada" className="max-h-48 object-contain" />}
        {sidewallCheck.data && <pre>{JSON.stringify(sidewallCheck.data, null, 2)}</pre>}
      </section>
    </main>
  )
}
