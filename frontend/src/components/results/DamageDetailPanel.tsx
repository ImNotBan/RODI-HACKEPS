import type { ReactNode } from 'react'
import { Sheet } from '../ui/Sheet'
import { EvidencePlaceholder } from './EvidencePlaceholder'

interface DamageDetailPanelProps {
  open: boolean
  onClose: () => void
  /** Número del marcador seleccionat. */
  number: number | null
  /** Valors ja formatats; sense dada: «—». TODO(contracte): taxonomia de danys (Q-09) segons docs/api.md. */
  zone?: string
  category?: string
  origin?: string
  /** Confirmar / descartar. TODO(Laia): acció sobre l'estat. */
  actions?: ReactNode
}

/** Detall d'un dany amb la foto d'evidència (FR-08). */
export function DamageDetailPanel({ open, onClose, number, zone, category, origin, actions }: DamageDetailPanelProps) {
  const rows: [string, string | undefined][] = [
    ['Zona', zone],
    ['Tipus', category],
    ['Origen', origin],
  ]
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid size-7 place-items-center rounded-full bg-fg font-sans text-sm font-bold text-bg">
            {number ?? '—'}
          </span>
          Dany {number ?? '—'}
        </span>
      }
      footer={actions}
    >
      <div className="flex flex-col gap-4">
        <EvidencePlaceholder label="Foto d'evidència · sense foto" className="aspect-[4/3]" />
        <div className="grid grid-cols-3 gap-2">
          <EvidencePlaceholder label="—" className="min-h-14" />
          <EvidencePlaceholder label="—" className="min-h-14" />
          <EvidencePlaceholder label="—" className="min-h-14" />
        </div>
        <dl className="divide-y divide-line rounded-xl border border-line bg-bg-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 px-3 py-2.5">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="text-sm font-medium">{v ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Sheet>
  )
}
