import { ClipboardList, FileText, Printer, Share2 } from 'lucide-react'
import { useState } from 'react'
import { AppShell } from '../app/AppShell'
import { Button } from '../components/ui/Button'
import { CustomerReport } from '../components/report/CustomerReport'
import { useReportDocuments, type ReportDocument } from '../hooks/useReportDocuments'
import { WorkshopSheet } from './report/WorkshopSheet'

type ShareState = 'idle' | 'shared' | 'copied' | 'error'

const SHARE_MESSAGE: Record<Exclude<ShareState, 'idle'>, string> = {
  shared: 'Informe compartit.',
  copied: 'Resum copiat al porta-retalls.',
  error: "No s'ha pogut compartir. Fes servir «Imprimir» per desar-lo en PDF.",
}

/**
 * 7 · Informe final: informe per al client i fitxa del taller, amb les dades de la inspecció.
 * - Imprimir: el document visible és una .print-area (styles/index.css): només s'imprimeix ell,
 *   i el diàleg del navegador permet «Desar com a PDF». Es genera al dispositiu, sense cap servei.
 * - Compartir: menú natiu del dispositiu (Web Share API) amb el resum en text; si no n'hi ha,
 *   es copia al porta-retalls. Només es comparteix si la persona usuària ho tria.
 */
export function ReportPage() {
  const [doc, setDoc] = useState<ReportDocument>('client')
  const [share, setShare] = useState<ShareState>('idle')
  const { data, date, fileName, customer, sheet, shareText } = useReportDocuments()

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

  const onPrint = () => {
    // El títol del document és el nom de fitxer que proposa «Desar com a PDF».
    const previousTitle = document.title
    document.title = fileName(doc)
    window.addEventListener('afterprint', () => (document.title = previousTitle), { once: true })
    window.print()
  }

  return (
    <AppShell
      route="report"
      primary={
        doc === 'client' ? (
          <Button variant="primary" size="lg" icon={<ClipboardList className="size-5" aria-hidden />} onClick={() => setDoc('taller')}>
            Veure fitxa del taller
          </Button>
        ) : (
          <Button variant="primary" size="lg" icon={<FileText className="size-5" aria-hidden />} onClick={() => setDoc('client')}>
            Veure informe del client
          </Button>
        )
      }
      secondary={
        <>
          <Button variant="secondary" icon={<Share2 className="size-4" aria-hidden />} onClick={() => void onShare()}>
            Compartir
          </Button>
          <Button variant="secondary" icon={<Printer className="size-4" aria-hidden />} onClick={onPrint}>
            Imprimir
          </Button>
        </>
      }
    >
      <p className="sr-only" aria-live="polite">
        {doc === 'client' ? 'Informe per al client' : 'Fitxa del taller'}
      </p>
      {share !== 'idle' && (
        <p role="status" className={`no-print mx-auto mb-3 w-full max-w-3xl text-sm ${share === 'error' ? 'text-crit' : 'text-fg-2'}`}>
          {SHARE_MESSAGE[share]}
        </p>
      )}
      {doc === 'client' ? <CustomerReport {...customer} /> : <WorkshopSheet data={sheet} date={date} />}
      {!data.completeness.isComplete && doc === 'client' && (
        <p className="no-print mx-auto mt-3 w-full max-w-3xl text-xs text-fg-2">
          Informe incomplet: la recomanació indica què no s'ha pogut revisar. La fitxa del taller en té el detall.
        </p>
      )}
    </AppShell>
  )
}
