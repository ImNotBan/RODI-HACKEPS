import { Camera, Check, CircleAlert, FileText, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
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

const SEMAPHORE: VisualStatus[] = ['correcte', 'planificar', 'canviar', 'critic']

/**
 * 6 · Revisió global. Resum visual: cotxe amb el color de cada roda i comptadors.
 * «Generar informe» queda bloquejat mentre falten rodes, la volta de 360° o hi ha anàlisis en curs.
 * Si una anàlisi no es pot completar (FR-09), es pot generar igualment un informe marcat com a incomplet.
 */
export function ReviewPage() {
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
      <div className="mx-auto grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="stage h-[340px] rounded-[var(--radius-stage)] p-1.5 sm:h-[420px] lg:h-[560px]">
          <VehicleViewer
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

        <div className="flex flex-col gap-3">
          {/* Instruments: quantes rodes hi ha a cada estat del semàfor, i danys */}
          <Card heading="Pneumàtics">
            <dl className="grid grid-cols-2 gap-2">
              {SEMAPHORE.map((s) => (
                <div key={s} className="well relative flex min-h-[104px] flex-col-reverse justify-between gap-3 overflow-hidden rounded-xl p-3">
                  {/* Filet del color de l'estat, encès només si alguna roda hi és */}
                  <span
                    aria-hidden
                    className="absolute inset-x-3 top-0 h-[2px] rounded-b-full"
                    style={{ background: counts[s] > 0 ? STATUS_COLOR[s] : 'transparent' }}
                  />
                  <dt className="min-w-0">
                    <StatusBadge status={s} size="sm" />
                  </dt>
                  <dd
                    className={`num-xl ${counts[s] > 0 ? 'text-fg' : 'text-muted'}`}
                    aria-label={`${STATUS_LABEL[s]}: ${counts[s]}`}
                  >
                    {counts[s]}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="label-caps">Danys a la carrosseria</p>
                <p className="mt-2 text-xs leading-[18px] text-muted">
                  {damages.analyzed
                    ? `${workshop.damages.confirmedIds.length} confirmats${
                        workshop.damages.discardedCount ? ` · ${workshop.damages.discardedCount} descartats` : ''
                      }`
                    : "Encara no s'ha analitzat la volta"}
                </p>
              </div>
              <p className={`num-xl shrink-0 ${damages.analyzed ? 'text-fg' : 'text-muted'}`}>
                {damages.analyzed ? damages.items.length : '—'}
              </p>
            </div>
          </Card>
          {missing.length > 0 && (
            <div className="rounded-[var(--radius-card)] border border-line-2 bg-bg-2/60 px-4 py-3.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-fg">
                <CircleAlert className="size-4 shrink-0 text-fg-2" aria-hidden />
                Abans de l'informe
              </p>
              <ul className="mt-2 flex flex-col gap-1.5 pl-6 text-sm text-fg-2">
                {missing.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-[8px] size-1 shrink-0 rounded-full bg-muted" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(workshop.usesMockData || workshop.hasManualData) && (
            <p className="text-xs text-muted">
              {[workshop.usesMockData && 'Inclou resultats simulats', workshop.hasManualData && 'inclou dades introduïdes a mà']
                .filter(Boolean)
                .join(' · ')}
              .
            </p>
          )}

          <p className="label-caps mt-2">Rodes</p>
          <ul className="panel flex flex-col overflow-hidden rounded-[var(--radius-card)]" aria-label="Rodes">
            {CAPTURE_ORDER.map((id) => (
              <li key={id} className="border-line not-first:border-t">
                <button
                  type="button"
                  onClick={() => selectWheel(id)}
                  aria-pressed={wheel === id}
                  className={`relative flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors duration-200 hover:bg-surface-2 ${
                    wheel === id ? 'bg-surface-2' : ''
                  }`}
                >
                  {wheel === id && <span aria-hidden className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-rodi" />}
                  <span
                    className={`grid h-7 w-9 shrink-0 place-items-center rounded-md border font-mono text-xs font-bold ${
                      wheel === id ? 'border-rodi/50 bg-rodi-dim text-rodi' : 'border-line-2 bg-bg-2 text-fg'
                    }`}
                  >
                    {id}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{WHEEL_POSITIONS[id].label}</span>
                  {views[id].tire.tread.source === 'manual' || views[id].tire.sidewall.source === 'manual' ? (
                    <Pencil className="size-3.5 text-fg-2" aria-label="Amb dades introduïdes a mà" />
                  ) : null}
                  <StatusBadge status={wheels[id]} size="sm" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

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
