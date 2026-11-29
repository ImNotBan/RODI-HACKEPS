/**
 * Motiu concret d'un error de l'anàlisi del dibuix.
 *
 * El backend (backend/app/algorithms/coin.py i app/main.py) respon TREAD_ANALYSIS_FAILED,
 * INVALID_TREAD_IMAGE o TREAD_IMAGE_TOO_LARGE amb «<zona>: <motiu>», p. ex.
 * «center: Tread surface edge is not visible on both sides of the coin.».
 * Aquí se n'extreu la zona i es tradueix el motiu en una indicació per al recepcionista,
 * perquè sàpiga quina foto ha de repetir i què ha de canviar.
 */

import type { TreadZoneKey } from '../services/inspection.service'

export interface TreadFailure {
  /** Zona que ha fallat, si el missatge la indica. */
  zone: TreadZoneKey | null
  /** Què ha de fer el recepcionista, en català. */
  advice: string
}

const TREAD_FAILURE_CODES = new Set([
  'TREAD_ANALYSIS_FAILED',
  'INVALID_TREAD_IMAGE',
  'TREAD_IMAGE_TOO_LARGE',
])

/** Fragment del missatge del backend → indicació. L'ordre importa: el primer que coincideix. */
const ADVICE: readonly [RegExp, string][] = [
  [/no one-euro coin circle detected/i, "No es troba la moneda. Acosta-t'hi perquè ompli el cercle i evita reflexos."],
  [/no readable coin ring/i, 'Es veu un cercle però no la vora daurada de la moneda. Evita reflexos i ombres sobre la moneda.'],
  [/centre is outside the image/i, 'La moneda queda fora de la foto. Centra-la dins del cercle.'],
  [/not enough tread is visible beside the coin/i, "No es veu prou goma als costats de la moneda. Allunya't una mica."],
  [
    /surface edge is not visible on both sides/i,
    "No es veu la vora de la goma a banda i banda de la moneda. Posa la càmera a l'altura de la goma i fes que la línia blanca coincideixi amb la vora.",
  ],
  [/too slanted/i, "El mòbil està massa inclinat. Posa'l recte, amb la línia blanca paral·lela a la goma."],
  [/coin appears tilted/i, 'La moneda està massa inclinada. Posa-la vertical dins del solc.'],
  [/coin outline is not a clear/i, 'El contorn de la moneda no es veu clar: pot estar inclinada, tapada o borrosa. Enfoca la moneda.'],
  [/intersect the lower half of the coin/i, 'La goma ha de tapar la part de baix de la moneda. Introdueix-la fins al fons del solc.'],
  [/indistinguishable from the coin bottom/i, "No es veu quina part de la moneda queda tapada. Posa la càmera a l'altura de la goma, no des de dalt."],
  [/not a supported image|cannot be empty/i, "La foto no s'ha pogut obrir. Repeteix-la."],
  [/no larger than|too large|exceeds/i, 'La foto és massa gran. Fes-ne una altra amb menys resolució.'],
]

const ZONE_PREFIX = /^(inner|center|outer):\s*/

const TREAD_ZONES: readonly TreadZoneKey[] = ['inner', 'center', 'outer']

const adviceFor = (reason: string) => ADVICE.find(([pattern]) => pattern.test(reason))?.[1] ?? reason

interface TreadError {
  code: string
  message: string
  /** detail del backend; TREAD_ANALYSIS_FAILED hi posa zones: { zona: motiu }. */
  detail?: Readonly<Record<string, unknown>> | null
}

/**
 * Indicació per a cada zona d'un mapa zona → motiu, en ordre interior, centre, exterior.
 * Serveix per a detail.zones (cap zona llegida) i per a failed_zones (resultat parcial).
 */
export function zoneFailures(byZone: Readonly<Record<string, unknown>> | null | undefined): TreadFailure[] {
  if (!byZone) return []
  return TREAD_ZONES.filter((zone) => typeof byZone[zone] === 'string').map((zone) => ({
    zone,
    advice: adviceFor(byZone[zone] as string),
  }))
}

/** Motiu de l'error del dibuix, o null si l'error no és de l'anàlisi del dibuix. */
export function treadFailure(error: TreadError | null | undefined): TreadFailure | null {
  return treadFailures(error)[0] ?? null
}

/**
 * Un motiu per cada zona que ha fallat, en ordre interior, centre, exterior.
 * Fa servir detail.zones quan el backend l'envia; si no, llegeix la zona del missatge.
 */
export function treadFailures(error: TreadError | null | undefined): TreadFailure[] {
  if (!error || !TREAD_FAILURE_CODES.has(error.code)) return []
  const zones = error.detail?.zones
  if (typeof zones === 'object' && zones !== null) {
    const failures = zoneFailures(zones as Record<string, unknown>)
    if (failures.length > 0) return failures
  }
  const match = ZONE_PREFIX.exec(error.message)
  const zone = match ? (match[1] as TreadZoneKey) : null
  const reason = match ? error.message.slice(match[0].length) : error.message
  return [{ zone, advice: adviceFor(reason) }]
}
