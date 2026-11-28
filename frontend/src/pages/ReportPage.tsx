import { ClipboardList, Printer, Share2 } from 'lucide-react'
import { AppShell } from '../app/AppShell'
import { Button } from '../components/ui/Button'
import { CustomerReport } from '../components/report/CustomerReport'
import { ALL_PENDING } from './visual-preview'

/**
 * 7 · Informe final. Només la plantilla visual, sense cap resultat:
 * totes les rodes «pendent», cap dany i tots els valors «—».
 * TODO(Laia): reunir les dades, generar l'informe, compartir i exportar a PDF;
 * la fitxa del taller (WorkshopSheet) és de la Laia.
 */
export function ReportPage() {
  const tires = {
    DE: { status: ALL_PENDING.DE },
    DD: { status: ALL_PENDING.DD },
    PE: { status: ALL_PENDING.PE },
    PD: { status: ALL_PENDING.PD },
  }

  return (
    <AppShell
      route="report"
      primary={
        <Button variant="primary" size="lg" icon={<ClipboardList className="size-5" aria-hidden />} pending>
          Fitxa del taller
        </Button>
      }
      secondary={
        <>
          <Button variant="secondary" icon={<Share2 className="size-4" aria-hidden />} pending>
            Compartir
          </Button>
          <Button variant="secondary" icon={<Printer className="size-4" aria-hidden />} pending>
            Imprimir
          </Button>
        </>
      }
    >
      <CustomerReport tires={tires} damages={[]} />
    </AppShell>
  )
}
