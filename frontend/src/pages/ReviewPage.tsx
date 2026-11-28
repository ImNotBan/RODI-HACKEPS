import { Camera, Check, CircleAlert, FileText, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { ScenePanel } from '../components/ui/ScenePanel'
import { formatMm } from '../components/ui/format'
import { StatusBadge } from '../components/ui/StatusBadge'
import { STATUS_COLOR, STATUS_LABEL, type VisualStatus } from '../components/ui/status'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { TireDetailPanel } from '../components/results/TireDetailPanel'
import { DamageDetailPanel } from '../components/results/DamageDetailPanel'
import { CorrectionSheet } from '../components/forms/CorrectionSheet'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { useClosePanelOnLeave } from '../hooks/useClosePanelOnLeave'
import { useReportData } from '../hooks/useReportData'
import { useAnalysisQueueSummary } from '../store/analysis-queue.store'
import { useInspectionStore } from '../store/inspection.store'
import {
  damageEvidenceUrl,
  sidewallFieldsVisual,
  treadZonesVisual,
  useDamagesView,
  useWheelViews,
  wheelStatuses,
} from '../store/selectors'
import { useUiStore } from '../store/ui.store'
import { useTheme } from '../hooks/useTheme'

const SEMAPHORE: VisualStatus[] = ['correcte', 'planificar', 'canviar', 'critic']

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
  if (queue.error > 0) missing.push(`${queue.error} anàlisis amb error`)
  // La matrícula no bloqueja: la pantalla del vehicle permet ometre-la.
  const canGenerate = completeness.missingWheels.length === 0 && completeness.damagesAnalyzed && !queue.busy

  const counts = Object.fromEntries(
    SEMAPHORE.map((status) => [status, WHEEL_IDS.filter((id) => wheels[id] === status).length]),
  ) as Record<VisualStatus, number>

  const goCapture = (id: WheelId) => {
    closePanel()
    navigate(`${ROUTES.capture}?roda=${id}`)
  }

  return (
    <AppShell
      route="review"
      immersive
      primary={
        <Button
          variant="primary"
          size="lg"
          icon={<FileText className="size-5" aria-hidden />}
          onClick={() => navigate(ROUTES.report)}
          disabled={!canGenerate}
        >
          {queue.busy ? 'Esperant les anàlisis…' : 'Generar informe'}
        </Button>
      }
      secondary={
        !canGenerate && !queue.busy ? (
          <Button variant="ghost" onClick={() => navigate(ROUTES.report)}>
            Generar informe incomplet
          </Button>
        ) : undefined
      }
    >
      {/* Escena principal: el cotxe amb el color de cada roda i els danys numerats */}
      <div className="scene-bg absolute inset-0" />
      <div className="absolute inset-x-0 top-0 bottom-[36%] lg:right-[420px] lg:bottom-0 xl:right-[440px]">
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
          <div>
            <p className="label-caps">Pneumàtics</p>
            {/* Instruments: quantes rodes hi ha a cada estat del semàfor */}
            <dl className="mt-3 grid grid-cols-4 gap-2">
              {SEMAPHORE.map((s) => (
                <div key={s} className="flex min-w-0 flex-col-reverse items-start gap-2">
                  <dt className="w-full min-w-0">
                    <span
                      aria-hidden
                      className="mb-2 block h-[2px] w-full rounded-full"
                      style={{ background: counts[s] > 0 ? STATUS_COLOR[s] : 'var(--color-line-2)' }}
                    />
                    <span className="block truncate text-[11px] font-semibold text-fg-2">{STATUS_LABEL[s]}</span>
                  </dt>
                  <dd className={`num text-[44px] leading-none font-medium tracking-[-0.04em] ${counts[s] > 0 ? 'text-fg' : 'text-muted'}`}>
                    {counts[s]}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/70 pt-3">
              <p className="text-sm text-fg-2">
                Danys a la carrosseria
                <span className="block text-xs text-muted">
                  {damages.analyzed
                    ? `${workshop.damages.confirmedIds.length} confirmats${
                        workshop.damages.discardedCount ? ` · ${workshop.damages.discardedCount} descartats` : ''
                      }`
                    : "Encara no s'ha analitzat la volta"}
                </span>
              </p>
              <p className={`num text-[32px] leading-none font-medium ${damages.analyzed ? 'text-fg' : 'text-muted'}`}>
                {damages.analyzed ? damages.items.length : '—'}
              </p>
            </div>
          </div>
        }
      >
        {missing.length > 0 && (
          <div className="rounded-xl border border-line-2 bg-black/20 px-3.5 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-fg">
              <CircleAlert className="size-4 shrink-0 text-fg-2" aria-hidden />
              Abans de l'informe
            </p>
            <ul className="mt-1.5 flex flex-col gap-1 pl-6 text-sm text-fg-2">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <p className="label-caps mb-2">Rodes</p>
          <ul className="flex flex-col" aria-label="Rodes">
            {CAPTURE_ORDER.map((id) => (
              <li key={id} className="border-line/70 not-first:border-t">
                <button
                  type="button"
                  onClick={() => selectWheel(id)}
                  aria-pressed={wheel === id}
                  className="relative flex min-h-14 w-full items-center gap-3 rounded-lg px-1 text-left transition-colors duration-200 hover:bg-white/[0.03]"
                >
                  <span
                    className={`grid h-7 w-9 shrink-0 place-items-center rounded-md border font-mono text-xs font-bold transition-colors duration-200 ${
                      wheel === id ? 'border-rodi bg-rodi text-rodi-ink' : 'border-line-2 text-fg'
                    }`}
                  >
                    {id}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{WHEEL_POSITIONS[id].label}</span>
                  {views[id].tire.tread.source === 'manual' || views[id].tire.sidewall.source === 'manual' ? (
                    <Pencil className="size-3.5 text-fg-2" aria-label="Amb dades introduïdes a mà" />
                  ) : null}
                  <span className="num w-12 text-right text-sm text-fg">
                    {formatMm(views[id].tire.tread.minimum_mm)}
                    <span className="ml-0.5 text-[10px] text-muted">mm</span>
                  </span>
                  <StatusBadge status={wheels[id]} size="sm" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        {(workshop.usesMockData || workshop.hasManualData) && (
          <p className="text-xs text-muted">
            {[workshop.usesMockData && 'Inclou resultats simulats', workshop.hasManualData && 'inclou dades introduïdes a mà']
              .filter(Boolean)
              .join(' · ')}
            .
          </p>
        )}
      </ScenePanel>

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
