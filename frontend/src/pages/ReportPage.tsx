import { ClipboardList, FileText, Plus, Printer, Share2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Sheet } from '../components/ui/Sheet'
import { useInspectionStore } from '../store/inspection.store'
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
 * - Nova inspecció: per al cotxe següent. Demana confirmació, perquè l'informe només viu en
 *   aquest dispositiu i es descarta (com «Nova inspecció» a la portada).
 */
export function ReportPage() {
  const [doc, setDoc] = useState<ReportDocument>('client')
  const [share, setShare] = useState<ShareState>('idle')
  const { data, date, fileName, customer, sheet, shareText } = useReportDocuments()
  const navigate = useNavigate()
  const startInspection = useInspectionStore((state) => state.startInspection)
  const [confirmNew, setConfirmNew] = useState(false)

  /** Descarta aquesta inspecció (dades i cua d'anàlisi) i obre la del vehicle següent. */
  const newInspection = () => {
    setConfirmNew(false)
    startInspection()
    navigate(ROUTES.vehicle)
  }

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
      title="Informe"
      primary={
        <Button variant="primary" size="lg" icon={<Share2 className="size-5" aria-hidden />} onClick={() => void onShare()}>
          {doc === 'client' ? "Compartir l'informe" : 'Compartir la fitxa'}
        </Button>
      }
      secondary={
        <>
          {/* Etiquetes curtes i sense partir: al mòbil caben dues per fila; si no hi caben, la
              barra (flex-wrap) les posa una sota l'altra en lloc de trepitjar-les. */}
          <Button
            variant="link"
            icon={<Printer className="size-4" aria-hidden />}
            onClick={onPrint}
            aria-label="Imprimir o desar en PDF"
            className="whitespace-nowrap"
          >
            Imprimir / PDF
          </Button>
          <Button
            variant="link"
            icon={<Plus className="size-4" aria-hidden />}
            onClick={() => setConfirmNew(true)}
            className="whitespace-nowrap"
          >
            Nova inspecció
          </Button>
        </>
      }
    >
      <div role="tablist" aria-label="Document" className="no-print mx-auto mb-5 grid w-full max-w-3xl grid-cols-2 gap-1 rounded-[var(--radius-control)] bg-bg-2 p-1">
        {(
          [
            ['client', 'Per al client', FileText],
            ['taller', 'Fitxa del taller', ClipboardList],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={doc === id}
            onClick={() => setDoc(id)}
            className={`pressable flex min-h-11 items-center justify-center gap-2 rounded-[9px] text-[15px] font-semibold ${
              doc === id ? 'bg-surface-3 text-fg shadow-card' : 'text-muted hover:text-fg-2'
            }`}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      {share !== 'idle' && (
        <p role="status" className={`no-print mx-auto mb-3 w-full max-w-3xl text-sm ${share === 'error' ? 'text-crit' : 'text-fg-2'}`}>
          {SHARE_MESSAGE[share]}
        </p>
      )}
      {doc === 'client' ? <CustomerReport {...customer} /> : <WorkshopSheet data={sheet} date={date} />}
      {!data.completeness.isComplete && doc === 'client' && (
        <p className="no-print mx-auto mt-4 w-full max-w-3xl text-xs text-fg-2">
          Informe incomplet: la recomanació indica què no s'ha pogut revisar. La fitxa del taller en té el detall.
        </p>
      )}
      <Sheet
        open={confirmNew}
        onClose={() => setConfirmNew(false)}
        title="Començar una inspecció nova?"
        size="half"
        footer={
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" icon={<Plus className="size-5" aria-hidden />} onClick={newInspection}>
              Començar la nova
            </Button>
            <Button variant="link" onClick={() => setConfirmNew(false)}>
              Tornar a l'informe
            </Button>
          </div>
        }
      >
        <p className="text-[15px] leading-[22px] text-fg-2">
          Aquest informe només es guarda en aquest dispositiu i s'esborrarà. Si encara el necessites, comparteix-lo o
          desa'l en PDF abans de continuar.
        </p>
      </Sheet>
    </AppShell>
  )
}
