/**
 * Tot el que necessiten la pantalla d'informe i la versió imprimible, calculat una sola vegada:
 * informe del client, fitxa del taller, recomanació, data i text per compartir.
 */

import { useMemo } from 'react'
import { buildRecommendation, buildShareText, formatReportDate } from '../lib/report-text'
import { customerReportVisual, workshopSheetVisual } from '../store/selectors'
import { useReportData } from './useReportData'

export type ReportDocument = 'client' | 'taller'

export function useReportDocuments() {
  const { workshop } = useReportData()
  return useMemo(() => {
    const recommendation = buildRecommendation(workshop)
    const date = formatReportDate(workshop.startedAt)
    return {
      data: workshop,
      recommendation,
      date,
      customer: customerReportVisual(workshop),
      sheet: workshopSheetVisual(workshop),
      shareText: buildShareText(workshop, recommendation, date),
    }
  }, [workshop])
}
