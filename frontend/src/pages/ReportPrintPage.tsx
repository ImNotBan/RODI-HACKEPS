/**
 * Versió imprimible de l'informe (/informe/imprimir?doc=client|taller), sense AppShell:
 * el diàleg d'impressió del navegador permet «Desar com a PDF». No cal cap llibreria ni
 * enviar dades a cap servei: el PDF es genera al dispositiu.
 *
 * S'obre el diàleg automàticament; ?auto=0 ho evita (proves).
 */

import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ROUTES } from '../app/routes'
import { CustomerReport } from '../components/report/CustomerReport'
import { ReportNotices } from './report/ReportNotices'
import { WorkshopSheet } from './report/WorkshopSheet'
import { Button } from '../components/ui/Button'
import { useReportDocuments, type ReportDocument } from '../hooks/useReportDocuments'

export const PRINT_ROUTE = '/informe/imprimir'

export function ReportPrintPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const doc: ReportDocument = params.get('doc') === 'taller' ? 'taller' : 'client'
  const auto = params.get('auto') !== '0'
  const { data, recommendation, date, customer, sheet } = useReportDocuments()

  useEffect(() => {
    if (!auto) return
    // Un instant perquè el navegador pinti el document abans d'obrir el diàleg.
    const timer = setTimeout(() => window.print(), 300)
    return () => clearTimeout(timer)
  }, [auto])

  // El títol és el nom de fitxer que proposa «Desar com a PDF»: data AAAA-MM-DD, sense «/».
  const fileDate = (data.startedAt ? new Date(data.startedAt) : new Date()).toISOString().slice(0, 10)
  useEffect(() => {
    const previousTitle = document.title
    document.title = [doc === 'taller' ? 'Fitxa taller' : 'Informe', data.vehicle?.plate, fileDate].filter(Boolean).join(' ')
    return () => {
      document.title = previousTitle
    }
  }, [doc, data.vehicle?.plate, fileDate])

  return (
    <main className="min-h-dvh bg-[#e9ebee] p-4 text-[#111] print:bg-white print:p-0">
      <div className="no-print mx-auto mb-4 flex w-full max-w-3xl gap-2">
        <Button variant="secondary" icon={<ArrowLeft className="size-4" aria-hidden />} onClick={() => navigate(ROUTES.report)}>
          Tornar
        </Button>
        <Button variant="primary" icon={<Printer className="size-4" aria-hidden />} onClick={() => window.print()}>
          Imprimir o desar PDF
        </Button>
      </div>
      <ReportNotices
        incomplete={!data.completeness.isComplete}
        usesMockData={data.usesMockData}
        hasManualData={data.hasManualData}
      />
      {doc === 'taller' ? (
        <WorkshopSheet data={sheet} date={date} />
      ) : (
        <CustomerReport plate={customer.plate} date={date} recommendation={recommendation} tires={customer.tires} damages={customer.damages} />
      )}
    </main>
  )
}
