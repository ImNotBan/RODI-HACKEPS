import { Camera, Check, CircleAlert, FileText, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { ScenePanel } from '../components/ui/ScenePanel'
import { WheelGrid, wheelGridItems, worstStatus } from '../components/results/WheelGrid'
import { StatusBadge } from '../components/ui/StatusBadge'
import { buildRecommendationParts } from '../lib/report-text'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { TireDetailPanel } from '../components/results/TireDetailPanel'
import { DamageDetailPanel } from '../components/results/DamageDetailPanel'
import { CorrectionSheet } from '../components/forms/CorrectionSheet'
import { type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { useClosePanelOnLeave } from '../hooks/useClosePanelOnLeave'
import { useReportData } from '../hooks/useReportData'
import { useAnalysisQueueSummary } from '../store/analysis-queue.store'
import { useInspectionStore } from '../store/inspection.store'
import {
  correctedAnalysisErrors,
  damageEvidenceUrl,
  sidewallFieldsVisual,
  treadZonesVisual,
  useDamagesView,
  useWheelViews,
  wheelStatuses,
} from '../store/selectors'
import { useUiStore } from '../store/ui.store'
import { useTheme } from '../hooks/useTheme'

/**
 * 6 · Revisió global. Resum visual: cotxe amb el color de cada roda i comptadors.
 * «Generar informe» queda bloquejat mentre falten rodes, la volta de 360° o hi ha anàlisis en curs.
 * Si una anàlisi no es pot completar (FR-09), es pot generar igualment un informe marcat com a incomplet.
 */
export function ReviewPage() {
  const { theme } = useTheme()
  const navigate = useNavigate()
  useClosePanelOnLeave()

  const views = useWheelViews()
  const wheels = wheelStatuses(views)
  const damages = useDamagesView()
  const queue = useAnalysisQueueSummary()
  const { workshop } = useReportData()
  const recommendation = buildRecommendationParts(workshop)[0]
  const setDamageReview = useInspectionStore((state) => state.setDamageReview)
  const { selectedWheelId, selectedDamageId, openPanel, viewMode, selectWheel, selectDamage, closePanel, setViewMode, toggleViewMode } =
    useUiStore()
  const wheel = openPanel === 'wheel' ? selectedWheelId : null
  const damage = openPanel === 'damage' ? selectedDamageId : null
  const currentDamage = damages.items.find((item) => item.damage.id === damage) ?? null
  const [correcting, setCorrecting] = useState<WheelId | null>(null)

  const { completeness } = workshop
  const missing: string[] = []
  // En l'ordre de captura, que és el que segueix el recepcionista.
  const missingWheels = CAPTURE_ORDER.filter((id) => completeness.missingWheels.includes(id))
  if (missingWheels.length > 0) missing.push(`Falten resultats de: ${missingWheels.join(', ')}`)
  if (!completeness.damagesAnalyzed) missing.push('Falta analitzar la volta de 360°')
  if (queue.busy) missing.push(`${queue.pending + queue.processing} anàlisis en curs`)
  // Edmon: els errors ja corregits a mà no són feina pendent.
  const openErrors = queue.error - correctedAnalysisErrors(views)
  if (openErrors > 0) missing.push(`${openErrors} anàlisis amb error`)
  // La matrícula no bloqueja: la pantalla del vehicle permet ometre-la.
  const canGenerate = completeness.missingWheels.length === 0
    && completeness.damagesAnalyzed
    && !queue.busy
    && openErrors === 0

  const goCapture = (id: WheelId) => {
    closePanel()
    navigate(`${ROUTES.capture}?roda=${id}`)
  }

  return (
    <AppShell
      route="review"
      title="Revisió"
      immersive
      skippable={!canGenerate && !queue.busy}
      skipLabel="Generar l'informe igualment"
      primary={
        <Button
          variant="primary"
          size="lg"
          icon={<FileText className="size-5" aria-hidden />}
          onClick={() => navigate(ROUTES.report)}
          disabled={!canGenerate}
          loading={queue.busy}
        >
          {queue.busy ? 'Esperant les anàlisis…' : "Generar l'informe"}
        </Button>
      }
    >
      {/* Escena principal: el cotxe amb el color de cada roda i els danys numerats */}
      <div className="scene-bg absolute inset-0" />
      <div className="absolute inset-x-0 top-0 bottom-[360px] lg:right-[420px] lg:bottom-0 xl:right-[440px]">
        <VehicleViewer
          key={theme} // en canviar de tema, el 3D torna a llegir els colors (styles/theme-light.css)
          wheels={wheels}
          damages={damages.markers}
          selectedWheel={wheel}
          selectedDamage={damage}
          onSelectWheel={selectWheel}
          onSelectDamage={selectDamage}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onToggleViewMode={toggleViewMode}
        />
      </div>

      <ScenePanel
        label="Resum de la revisió"
        summary={
          <div className="flex flex-col gap-3">
            {/* Resultat global: l'estat més greu i la recomanació principal (lib/report-text) */}
            <section aria-label="Resultat global" className="flex items-start gap-3 border-b border-line pb-3">
              <div className="min-w-0 flex-1">
                <p className="label-caps">Resultat global</p>
                <p className="mt-1 text-[15px] leading-5 font-semibold text-fg">{recommendation ?? 'Falten mesures per donar un resultat.'}</p>
              </div>
              <StatusBadge status={worstStatus(wheels)} />
            </section>
            {missing.length > 0 && (
              <div role="status" className="flex items-start gap-2 text-[13px] leading-5 text-fg-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>
                  <span className="font-semibold text-fg">Abans de l'informe: </span>
                  {missing.join(' · ')}
                </p>
              </div>
            )}
            <WheelGrid items={wheelGridItems(views, wheels)} selected={wheel} onSelect={selectWheel} />
            <div className="flex min-h-11 items-center justify-between gap-3">
              <p className="text-[15px] font-semibold">
                Danys a la carrosseria
                <span className="block text-xs font-normal text-muted">
                  {damages.analyzed
                    ? `${workshop.damages.confirmedIds.length} confirmats${
                        workshop.damages.discardedCount ? ` · ${workshop.damages.discardedCount} descartats` : ''
                      }${
                        damages.markers.length < damages.items.length
                          ? ` · ${damages.items.length - damages.markers.length} sense costat indicat`
                          : ''
                      } · toca un número per revisar-lo`
                    : "Encara no s'ha analitzat la volta"}
                </span>
              </p>
              <p className={`num text-[28px] leading-none ${damages.analyzed ? 'text-fg' : 'text-muted'}`}>
                {damages.analyzed ? damages.items.length : '—'}
              </p>
            </div>
            {(workshop.usesMockData || workshop.hasManualData) && (
              <p className="-mt-1 flex items-center gap-1.5 text-xs text-muted">
                {workshop.hasManualData && <Pencil className="size-3.5" aria-hidden />}
                {[workshop.usesMockData && 'Inclou resultats simulats', workshop.hasManualData && 'dades introduïdes a mà']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        }
      />

      <TireDetailPanel
        open={wheel !== null}
        onClose={closePanel}
        wheel={wheel}
        status={wheel ? wheels[wheel] : 'pendent'}
        zones={treadZonesVisual(views[wheel ?? 'DE'].tire.tread, wheel ? views[wheel].treadBusy : false)}
        sidewall={sidewallFieldsVisual(views[wheel ?? 'DE'].tire.sidewall)}
        actions={
          <div className="flex gap-2 [&>*]:flex-1">
            <Button
              variant="secondary"
              icon={<Pencil className="size-4" aria-hidden />}
              onClick={() => {
                if (!wheel) return
                closePanel()
                setCorrecting(wheel)
              }}
            >
              Introduir a mà
            </Button>
            <Button variant="primary" icon={<Camera className="size-4" aria-hidden />} onClick={() => wheel && goCapture(wheel)}>
              Tornar a capturar
            </Button>
          </div>
        }
      />
      <DamageDetailPanel
        open={currentDamage !== null}
        onClose={closePanel}
        number={currentDamage?.number ?? null}
        zone={currentDamage?.zoneLabel}
        category={currentDamage ? `${currentDamage.typeLabel} · ${currentDamage.severityLabel}` : undefined}
        origin={currentDamage?.origin}
        evidenceUrl={currentDamage ? damageEvidenceUrl(currentDamage.damage) : undefined}
        evidenceTimestampSeconds={currentDamage?.damage.evidence?.timestamp_seconds}
        actions={
          currentDamage && (
            <div className="flex gap-2 [&>*]:flex-1">
              <Button
                variant="secondary"
                icon={<Trash2 className="size-4" aria-hidden />}
                onClick={() => {
                  setDamageReview(currentDamage.damage.id, 'discarded')
                  closePanel()
                }}
              >
                Descartar
              </Button>
              <Button
                variant="primary"
                icon={<Check className="size-4" aria-hidden />}
                onClick={() => {
                  setDamageReview(currentDamage.damage.id, 'confirmed')
                  closePanel()
                }}
              >
                Confirmar
              </Button>
            </div>
          )
        }
      />
      <CorrectionSheet wheel={correcting} onClose={() => setCorrecting(null)} />
    </AppShell>
  )
}
