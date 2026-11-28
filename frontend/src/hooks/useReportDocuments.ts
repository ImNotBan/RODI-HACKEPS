/**
 * Tot el que necessita la pantalla d'informe, calculat una sola vegada:
 * informe del client, fitxa del taller, data, text per compartir i nom del PDF.
 */

import { useMemo } from 'react'
import { buildRecommendation, buildShareText, formatReportDate } from '../lib/report-text'
import { customerReportVisual, workshopSheetVisual } from '../store/selectors'
import { useReportData } from './useReportData'

export type ReportDocument = 'client' | 'taller'

export function useReportDocuments() {
  const { workshop } = useReportData()
  return useMemo(() => {
    const date = formatReportDate(workshop.startedAt)
    // Data AAAA-MM-DD per al nom de fitxer (sense «/»).
    const fileDate = (workshop.startedAt ? new Date(workshop.startedAt) : new Date()).toISOString().slice(0, 10)
    return {
      data: workshop,
      date,
      customer: customerReportVisual(workshop),
      sheet: workshopSheetVisual(workshop),
      shareText: buildShareText(workshop, buildRecommendation(workshop), date),
      /** Nom proposat per a «Desar com a PDF», p. ex. «Fitxa taller 1234 BCD 2026-11-28». */
      fileName: (doc: ReportDocument) =>
        [doc === 'taller' ? 'Fitxa taller' : 'Informe', workshop.vehicle?.plate, fileDate].filter(Boolean).join(' '),
    }
  }, [workshop])
}
