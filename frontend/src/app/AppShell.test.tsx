import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppShell } from './AppShell'

describe('AppShell', () => {
  it('mostra una acció accessible per saltar a la secció següent', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/pneumatics']}>
        <AppShell route="tires" skippable>
          <p>Captura de pneumàtics</p>
        </AppShell>
      </MemoryRouter>,
    )

    expect(html).toContain('Saltar secció')
    expect(html).toContain('aria-label="Saltar secció. Anar a Carrosseria 360°"')
  })

  it('no mostra el salt quan la pantalla no defineix una secció següent', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/informe']}>
        <AppShell route="report" skippable>
          <p>Informe final</p>
        </AppShell>
      </MemoryRouter>,
    )

    expect(html).not.toContain('Saltar secció')
  })

  it('torna a la pantalla que ha originat el salt de secció', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/carrosseria',
            state: {
              sectionSkippedFrom: {
                path: '/pneumatics',
                title: 'Pneumàtics',
              },
            },
          },
        ]}
      >
        <AppShell route="exterior">
          <p>Carrosseria</p>
        </AppShell>
      </MemoryRouter>,
    )

    expect(html).toContain('href="/pneumatics"')
    expect(html).toContain('aria-label="Tornar a Pneumàtics"')
  })

  it('conserva la roda seleccionada quan es torna després del salt', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/carrosseria',
            state: {
              sectionSkippedFrom: {
                path: '/escaneig?roda=PD',
                title: 'PD · Posterior dreta',
              },
            },
          },
        ]}
      >
        <AppShell route="exterior">
          <p>Carrosseria</p>
        </AppShell>
      </MemoryRouter>,
    )

    expect(html).toContain('href="/escaneig?roda=PD"')
    expect(html).toContain('aria-label="Tornar a PD · Posterior dreta"')
  })
})
