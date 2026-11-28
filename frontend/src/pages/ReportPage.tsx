import { ClipboardList, FileText, Printer, Share2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { Button } from '../components/ui/Button'
import { CustomerReport } from '../components/report/CustomerReport'
import { useReportDocuments, type ReportDocument } from '../hooks/useReportDocuments'
import { PRINT_ROUTE } from './ReportPrintPage'
import { ReportNotices } from './report/ReportNotices'
import { WorkshopSheet } from './report/WorkshopSheet'

type ShareState = 'idle' | 'shared' | 'copied' | 'error'

const SHARE_MESSAGE: Record<Exclude<ShareState, 'idle'>, string> = {
  shared: 'Informe compartit.',
  copied: "Resum copiat al porta-retalls.",
  error: "No s'ha pogut compartir. Fes servir «Imprimir» per desar-lo en PDF.",
}

/**
 * 7 · Informe final: informe per al client i fitxa del taller, amb les dades de la inspecció.
 * - Imprimir: versió sense interfície (/informe/imprimir) per imprimir o «Desar com a PDF».
 * - Compartir: menú natiu del dispositiu (Web Share API) amb el resum en text; si no n'hi ha,
 *   es copia al porta-retalls. Només es comparteix si la persona usuària ho tria.
 */
export function ReportPage() {
  const navigate = useNavigate()
  const [doc, setDoc] = useState<ReportDocument>('client')
  const [share, setShare] = useState<ShareState>('idle')
  const { data, recommendation, date, customer, sheet, shareText } = useReportDocuments()

  const onShare = async () => {
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: "Informe d'inspecció · Rodi Vision", text: shareText })
        setShare('shared')
      } else {
        await navigator.clipboard.writeText(shareText)
        setShare('copied')
      }
    } catch (error) {
      // Tancar el menú de compartir no és un error.
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShare('error')
    }
  }

  return (
    <AppShell
      route="report"
      primary={
        doc === 'client' ? (
          <Button variant="primary" size="lg" icon={<ClipboardList className="size-5" aria-hidden />} onClick={() => setDoc('taller')}>
            Fitxa del taller
          </Button>
        ) : (
          <Button variant="primary" size="lg" icon={<FileText className="size-5" aria-hidden />} onClick={() => setDoc('client')}>
            Informe del client
          </Button>
        )
      }
      secondary={
        <>
          <Button variant="secondary" icon={<Share2 className="size-4" aria-hidden />} onClick={() => void onShare()}>
            Compartir
          </Button>
          <Button variant="secondary" icon={<Printer className="size-4" aria-hidden />} onClick={() => navigate(`${PRINT_ROUTE}?doc=${doc}`)}>
            Imprimir
          </Button>
        </>
      }
    >
      <p className="sr-only" aria-live="polite">
        {doc === 'client' ? 'Informe per al client' : 'Fitxa del taller'}
      </p>
      {share !== 'idle' && (
        <p role="status" className={`mx-auto mb-3 w-full max-w-3xl text-sm ${share === 'error' ? 'text-crit' : 'text-fg-2'}`}>
          {SHARE_MESSAGE[share]}
        </p>
      )}
      <ReportNotices incomplete={!data.completeness.isComplete} usesMockData={data.usesMockData} hasManualData={data.hasManualData} />
      {doc === 'client' ? (
        <CustomerReport plate={customer.plate} date={date} recommendation={recommendation} tires={customer.tires} damages={customer.damages} />
      ) : (
        <WorkshopSheet data={sheet} date={date} />
      )}
    </AppShell>
  )
}
