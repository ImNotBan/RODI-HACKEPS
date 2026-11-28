/**
 * Avisos d'honestedat de l'informe: incomplet, dades simulades, dades introduïdes a mà.
 * Es mostren a sobre del document i també s'imprimeixen.
 * Propietària: Laia. CustomerReport (Edmon) no té cap prop per a aquests avisos.
 */

import { FlaskConical, Pencil, TriangleAlert } from 'lucide-react'

interface ReportNoticesProps {
  incomplete: boolean
  usesMockData: boolean
  hasManualData: boolean
}

export function ReportNotices({ incomplete, usesMockData, hasManualData }: ReportNoticesProps) {
  const notices = [
    incomplete && { icon: TriangleAlert, text: "Informe incomplet: hi ha parts de la inspecció sense resultat." },
    usesMockData && { icon: FlaskConical, text: "Inclou resultats simulats: encara no provenen de l'algoritme real." },
    hasManualData && { icon: Pencil, text: 'Inclou dades introduïdes a mà pel recepcionista.' },
  ].filter((notice): notice is { icon: typeof TriangleAlert; text: string } => Boolean(notice))

  if (notices.length === 0) return null
  return (
    <ul className="mx-auto mb-3 flex w-full max-w-3xl flex-col gap-1.5 print:mb-4" aria-label="Avisos de l'informe">
      {notices.map(({ icon: Icon, text }) => (
        <li
          key={text}
          className="flex items-start gap-2 rounded-xl border border-[#d9dce1] bg-white px-3 py-2 text-sm text-[#111] print:rounded-none print:border-[#111]"
        >
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {text}
        </li>
      ))}
    </ul>
  )
}
