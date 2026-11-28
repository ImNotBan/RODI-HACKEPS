/**
 * Dades de l'informe a partir de l'store, per a les plantilles de l'Edmon:
 *   const { workshop, customer } = useReportData()
 *   <WorkshopSheet data={workshop} />  ·  <CustomerReport data={customer} />
 */

import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  buildReportData,
  toCustomerReport,
  type CustomerReportData,
  type WorkshopSheetData,
} from '../lib/report-data'
import { useInspectionStore } from '../store/inspection.store'

export function useReportData(): { workshop: WorkshopSheetData; customer: CustomerReportData } {
  const input = useInspectionStore(
    useShallow(({ startedAt, vehicle, wheels, damages, damageReview }) => ({
      startedAt,
      vehicle,
      wheels,
      damages,
      damageReview,
    })),
  )
  return useMemo(() => {
    const workshop = buildReportData(input)
    return { workshop, customer: toCustomerReport(workshop) }
  }, [input])
}
