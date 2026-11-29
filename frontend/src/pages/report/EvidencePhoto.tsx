/**
 * Foto d'evidència d'un dany, com a la fitxa d'entrada de referència: vista general amb el dany
 * encerclat i numerat, i vista ampliada de la zona.
 *
 * `region` és el requadre aproximat del dany en fraccions (0–1) del fotograma (contracte:
 * DamageEvidence.region). Sense regió, només es mostra el fotograma, sense cercle ni ampliació.
 * Tot es fa amb percentatges sobre la mateixa imatge: no es retalla ni es copia cap píxel.
 */

import { useState, type CSSProperties } from 'react'
import type { DamageRegion } from '../../services/api-types'

/** Marge del cercle al voltant del requadre, i quant context es veu a la vista ampliada. */
const RING_PADDING = 0.35
const ZOOM_CONTEXT = 2.4
const ZOOM_MIN = 0.28

interface Box {
  x: number
  y: number
  width: number
  height: number
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Requadre ampliat al voltant del centre de la regió, sense sortir del fotograma. */
function grow(region: DamageRegion, factor: number, minSize = 0): Box {
  const width = clamp(Math.max(region.width * factor, minSize), 0, 1)
  const height = clamp(Math.max(region.height * factor, minSize), 0, 1)
  const cx = region.x + region.width / 2
  const cy = region.y + region.height / 2
  return { x: clamp(cx - width / 2, 0, 1 - width), y: clamp(cy - height / 2, 0, 1 - height), width, height }
}

/** Posició d'una caixa (en fraccions del fotograma) dins d'una finestra del mateix fotograma. */
const within = (box: Box, view: Box): CSSProperties => ({
  left: `${((box.x - view.x) / view.width) * 100}%`,
  top: `${((box.y - view.y) / view.height) * 100}%`,
  width: `${(box.width / view.width) * 100}%`,
  height: `${(box.height / view.height) * 100}%`,
})

const FULL: Box = { x: 0, y: 0, width: 1, height: 1 }

function Ring({ box, view, number }: { box: Box; view: Box; number: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute" style={within(box, view)}>
      <span className="absolute inset-0 rounded-[50%] border-2 border-[#c8102e] shadow-[0_0_0_1px_rgb(255_255_255/0.6)]" />
      <span className="absolute -top-2.5 -right-1 grid size-5 place-items-center rounded-full bg-[#c8102e] text-[11px] font-bold text-white">
        {number}
      </span>
    </span>
  )
}

interface EvidencePhotoProps {
  src: string
  region?: DamageRegion | null
  number: number
  alt: string
  /** Mostra també la vista ampliada (fitxa del taller). */
  withZoom?: boolean
}

export function EvidencePhoto({ src, region, number, alt, withZoom = false }: EvidencePhotoProps) {
  // Mida natural del fotograma: cal per donar a la vista ampliada la proporció del retall.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const ring = region ? grow(region, 1 + RING_PADDING * 2) : null
  const zoom = region ? grow(region, ZOOM_CONTEXT, ZOOM_MIN) : null

  return (
    // Mides acotades (com la fitxa de referència): els fotogrames del mòbil són verticals i, a
    // tota l'amplada, ocuparien una pàgina sencera.
    <div className="flex items-start gap-2">
      <div className="relative w-[40%] max-w-[180px] shrink-0 overflow-hidden rounded-lg bg-[var(--report-inset)]">
        <img
          src={src}
          alt={alt}
          className="block h-auto w-full"
          onLoad={(event) => setSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
        />
        {ring && <Ring box={ring} view={FULL} number={number} />}
      </div>
      {withZoom && zoom && ring && size && (
        <div
          className="relative min-w-0 flex-1 overflow-hidden rounded-lg bg-[var(--report-inset)] sm:max-w-[300px]"
          style={{ aspectRatio: `${zoom.width * size.w} / ${zoom.height * size.h}` }}
        >
          <img
            src={src}
            alt=""
            aria-hidden
            className="absolute block h-auto max-w-none"
            style={{
              width: `${100 / zoom.width}%`,
              left: `${(-zoom.x / zoom.width) * 100}%`,
              top: `${(-zoom.y / zoom.height) * 100}%`,
            }}
          />
          <Ring box={ring} view={zoom} number={number} />
        </div>
      )}
    </div>
  )
}
