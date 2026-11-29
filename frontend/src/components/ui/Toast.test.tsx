import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast, ToastViewport, useToast } from './Toast'

describe('toasts', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useToast.getState().clear()
  })

  afterEach(() => {
    useToast.getState().clear()
    vi.useRealTimers()
  })

  it('manté els errors accionables i els anuncia amb la roda', () => {
    toast("No s'ha pogut analitzar el dibuix.", {
      id: 'wheel-analysis:PD:tread',
      title: 'Roda PD · Posterior dreta',
      tone: 'error',
      action: { label: 'Tornar a analitzar', onClick: vi.fn() },
    })

    vi.advanceTimersByTime(30_000)
    expect(useToast.getState().items).toHaveLength(1)
    const html = renderToStaticMarkup(
      <ToastViewport items={useToast.getState().items} dismiss={useToast.getState().dismiss} />,
    )
    expect(html).toContain('role="alert"')
    expect(html).toContain('Roda PD · Posterior dreta')
    expect(html).toContain('Tornar a analitzar')
    expect(html).toContain("Tancar l&#x27;avís: Roda PD · Posterior dreta")
  })

  it('posa en cua avisos simultanis sense sobreescriure rodes diferents', () => {
    toast('Error del flanc', { id: 'wheel-analysis:DE:sidewall', title: 'Roda DE', tone: 'error' })
    toast('Error del dibuix', { id: 'wheel-analysis:PE:tread', title: 'Roda PE', tone: 'warning' })
    expect(useToast.getState().items.map((item) => item.title)).toEqual(['Roda DE', 'Roda PE'])
    const html = renderToStaticMarkup(
      <ToastViewport items={useToast.getState().items} dismiss={useToast.getState().dismiss} />,
    )
    expect(html).toContain('1 de 2 avisos')
    expect(html).toContain('role="status"')
  })

  it('anuncia un resultat parcial de manera no assertiva', () => {
    toast('Falta la zona central', { tone: 'warning', title: 'Roda DD' })
    const html = renderToStaticMarkup(
      <ToastViewport items={useToast.getState().items} dismiss={useToast.getState().dismiss} />,
    )
    expect(html).toContain('role="status"')
    expect(html).not.toContain('role="alert"')
  })

  it('manté més de tres errors en cua i n’indica el recompte en mòbil', () => {
    for (const wheel of ['DE', 'DD', 'PE', 'PD']) {
      toast('Error', { id: wheel, title: `Roda ${wheel}`, tone: 'error' })
    }

    let html = renderToStaticMarkup(
      <ToastViewport items={useToast.getState().items} dismiss={useToast.getState().dismiss} />,
    )
    expect(html.match(/data-toast="true"/g)).toHaveLength(3)
    expect(html).toContain('1 de 4 avisos')
    expect(html).not.toContain('Roda PD')

    useToast.getState().dismiss('DE')
    html = renderToStaticMarkup(
      <ToastViewport items={useToast.getState().items} dismiss={useToast.getState().dismiss} />,
    )
    expect(html).toContain('Roda PD')
  })

  it('substitueix el mateix avís quan la reanàlisi es completa', () => {
    toast('Error', { id: 'wheel-analysis:DD:tread', tone: 'error' })
    toast('Reanàlisi completada', { id: 'wheel-analysis:DD:tread', tone: 'success', durationMs: 3_500 })

    expect(useToast.getState().items).toMatchObject([{ message: 'Reanàlisi completada', tone: 'success' }])
    vi.advanceTimersByTime(3_500)
    expect(useToast.getState().items).toEqual([])
  })
})
