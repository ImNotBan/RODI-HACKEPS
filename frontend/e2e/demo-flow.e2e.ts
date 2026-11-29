import { expect, test } from '@playwright/test'

test.beforeAll(async ({ request }) => {
  const health = await request.get('/api/health').catch(() => null)
  expect(health?.ok(), 'El backend ha d\'estar en marxa a 127.0.0.1:8000').toBeTruthy()
})

test('demo: inici → pneumàtics → correcció → 360° → revisió → informe', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')
  await page.getByRole('button', { name: 'Veure una demo' }).click()
  await expect(page).toHaveURL(/\/pneumatics$/)
  await expect(page.getByText('Les quatre rodes estan capturades')).toBeVisible()

  // Detall d'una roda i correcció manual (FR-09)
  await page.getByRole('button', { name: /^Posterior esquerra: Canviar, 2,6 mm/ }).click()
  await page.getByRole('button', { name: 'Corregir a mà' }).click()
  await expect(page.getByRole('heading', { name: /introduir a mà/i })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel·lar' }).click()

  await page.getByRole('button', { name: /passar a la carrosseria/i }).click()
  await expect(page).toHaveURL(/\/carrosseria$/)
  await expect(page.getByRole('link', { name: 'Tornar a Pneumàtics' })).toBeVisible()

  await page.getByRole('button', { name: /continuar a la revisi/i }).click()
  await expect(page).toHaveURL(/\/revisio$/)
  await expect(page.getByText(/recomanem substituir/i).first()).toBeVisible()

  // L'estat sobreviu a una recàrrega (sessionStorage)
  await page.reload()
  await expect(page.getByText(/recomanem substituir/i).first()).toBeVisible()

  await page.getByRole('button', { name: /generar l'informe/i }).click()
  await expect(page).toHaveURL(/\/informe/)
  await expect(page.getByRole('heading', { name: /informe d'inspecció de pneumàtics/i })).toBeVisible()
  await expect(page.getByText(/RV-\d{8}-\d{4}/)).toBeVisible()
  // Les dades simulades no es presenten com a reals
  await expect(page.getByText('Dades de demostració.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir o desar en PDF' })).toBeVisible()

  expect(errors).toEqual([])
})

test('demo guiada: analitza la primera roda i completa les altres amb mocks explícits', async ({ page }) => {
  let sidewallRequests = 0
  let treadRequests = 0
  await page.route('**/api/analyze/sidewall', (route) => {
    sidewallRequests++
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mock: false,
        filename: 'flanc.png',
        result: {
          width_mm: 205,
          aspect_ratio: 55,
          construction: 'R',
          rim_inches: 16,
          load_index: 91,
          load_kg: 615,
          speed_index: 'V',
          speed_kmh: 240,
          dot_week: 34,
          dot_year: 2023,
          confidence: 0,
        },
      }),
    })
  })
  await page.route('**/api/analyze/tread', (route) => {
    treadRequests++
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mock: false,
        filenames: ['inner.png', 'center.png', 'outer.png'],
        result: {
          inner_mm: 4.8,
          center_mm: 4.7,
          outer_mm: 4.6,
          minimum_mm: 4.6,
          status: 'ok',
          confidence: 0.91,
        },
      }),
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: /nova inspecci/i }).click()
  await page.getByRole('textbox', { name: /matrícula/i }).fill('1234 BBC')
  await page.getByRole('button', { name: /passar als pneum/i }).click()
  await page.getByRole('button', { name: /fotografiar roda/i }).click()

  await expect(page.getByRole('button', { name: /saltar anàlisi i carregar dades simulades/i })).toHaveCount(0)

  let chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Galeria' }).click()
  await (await chooser).setFiles({ name: 'flanc.png', mimeType: 'image/png', buffer: PNG_1PX })

  for (const name of ['inner.png', 'center.png', 'outer.png']) {
    chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Galeria' }).click()
    await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: PNG_1PX })
  }

  await page.getByRole('button', { name: /següent: posterior esquerra/i }).click()
  await expect(page).toHaveURL(/\/escaneig\?roda=PE$/)

  const skip = () => page.getByRole('button', { name: /saltar anàlisi i carregar dades simulades/i })
  await expect(skip()).toBeVisible()
  // L'entrada de pàgina trasllada breument el contingut; després no hi ha d'haver overflow real.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true)
  const skipBox = await skip().boundingBox()
  const galleryBox = await page.getByRole('button', { name: 'Galeria' }).boundingBox()
  expect(skipBox).not.toBeNull()
  expect(galleryBox).not.toBeNull()
  expect(skipBox!.y + skipBox!.height).toBeLessThanOrEqual(galleryBox!.y)
  await skip().click()
  await expect(page).toHaveURL(/\/escaneig\?roda=PD$/)
  await expect(page.getByText(/completada amb dades simulades/i)).toBeVisible()

  await skip().click()
  await expect(page).toHaveURL(/\/escaneig\?roda=DD$/)
  await skip().click()
  await expect(page).toHaveURL(/\/pneumatics$/)
  await expect(page.getByText('Les quatre rodes estan capturades')).toBeVisible()
  const wheels = page.getByRole('list', { name: 'Rodes' })
  await expect(wheels.getByText('Simulat', { exact: true })).toHaveCount(3)
  await expect(wheels.getByRole('button', { name: /Posterior esquerra: Canviar, 2,6 mm, dades simulades/i })).toBeVisible()
  expect(sidewallRequests).toBe(1)
  expect(treadRequests).toBe(1)

  await page.goto('/escaneig?roda=DE')
  await expect(page.getByText('Resultat simulat: encara no prové de l\'algoritme real.')).toHaveCount(0)
  await page.goto('/escaneig?roda=PE')
  await expect(page.getByText('Resultat simulat: encara no prové de l\'algoritme real.')).toBeVisible()
})

test('sense backend: avís a l\'inici i correcció manual a la captura', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())

  await page.goto('/')
  await expect(page.getByText("Sense connexió amb el servidor d'anàlisi")).toBeVisible()

  await page.getByRole('button', { name: /nova inspecci/i }).click()
  await page.getByRole('textbox', { name: /matrícula/i }).fill('1234 BBC')
  await page.getByRole('button', { name: /passar als pneum/i }).click()
  await page.getByRole('button', { name: /fotografiar roda/i }).click()

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Galeria' }).click()
  await (await chooser).setFiles({ name: 'flanc.png', mimeType: 'image/png', buffer: PNG_1PX })

  await page.getByRole('tab', { name: /flanc/i }).click()
  await expect(page.getByText("L'anàlisi no s'ha completat")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tornar a provar' })).toBeVisible()
  await page.getByRole('button', { name: 'Introduir a mà' }).first().click()
  await expect(page.getByRole('heading', { name: /introduir a mà/i })).toBeVisible()
})

test('una fallada en segon pla identifica la roda i torna al bloc que cal repetir', async ({ page }) => {
  await page.route('**/api/analyze/sidewall', (route) =>
    route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        detail: {
          code: 'SIDEWALL_CORRECTION_REQUIRED',
          message: 'Check and enter the marked sidewall fields.',
          readable_values: {},
          fields: [{ field: 'dot_date', message: 'Enter the DOT.' }],
        },
      }),
    }),
  )

  await page.goto('/')
  await page.getByRole('button', { name: /nova inspecci/i }).click()
  await page.getByRole('textbox', { name: /matrícula/i }).fill('1234 BBC')
  await page.getByRole('button', { name: /passar als pneum/i }).click()
  await page.getByRole('button', { name: /fotografiar roda/i }).click()

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Galeria' }).click()
  await (await chooser).setFiles({ name: 'flanc.png', mimeType: 'image/png', buffer: PNG_1PX })

  // La captura canvia a «Dibuix», però l'observador global no perd l'error del flanc.
  await expect(page.getByRole('tab', { name: /dibuix/i })).toHaveAttribute('aria-selected', 'true')
  const notice = page.getByRole('alert').filter({ hasText: 'Roda DE · Davantera esquerra' })
  await expect(notice).toContainText("No s'han pogut llegir tots els camps del flanc")
  await notice.getByRole('button', { name: 'Revisar roda' }).focus()
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(/\/escaneig\?roda=DE&tipus=flanc$/)
  await expect(page.getByRole('tab', { name: /flanc/i })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Falten camps del flanc')).toBeVisible()
  await expect(page.locator('#wheel-analysis-problem')).toBeFocused()
})

test('un resultat parcial conserva les fotos i enfoca només la zona fallida', async ({ page }) => {
  await page.route('**/api/analyze/tread', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mock: false,
        filenames: ['inner.png', 'center.png', 'outer.png'],
        result: {
          inner_mm: 4.8,
          center_mm: null,
          outer_mm: 4.6,
          minimum_mm: 4.6,
          status: 'ok',
          confidence: 0.78,
          failed_zones: { center: 'No readable coin ring detected.' },
        },
      }),
    }),
  )

  await page.goto('/')
  await page.getByRole('button', { name: /nova inspecci/i }).click()
  await page.getByRole('textbox', { name: /matrícula/i }).fill('1234 BBC')
  await page.getByRole('button', { name: /passar als pneum/i }).click()
  await page.getByRole('button', { name: /fotografiar roda/i }).click()
  await page.getByRole('tab', { name: /dibuix/i }).click()

  for (const name of ['inner.png', 'center.png', 'outer.png']) {
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Galeria' }).click()
    await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: PNG_1PX })
  }

  const notice = page.getByRole('status').filter({ hasText: 'Roda DE · Davantera esquerra' })
  await expect(notice).toContainText("No s'ha pogut llegir la zona central del dibuix")
  await notice.getByRole('button', { name: 'Repetir la foto' }).click()

  await expect(page).toHaveURL(/\/escaneig\?roda=DE&tipus=dibuix&zona=center$/)
  await expect(page.getByRole('button', { name: 'Repetir centre' })).toBeVisible()
  await expect(page.getByText('Falta llegir una zona')).toBeVisible()
})

test('dues zones fallides es repeteixen totes abans de reanalitzar', async ({ page }) => {
  let treadRequests = 0
  const requestBodies: string[] = []
  await page.route('**/api/analyze/tread', (route) => {
    treadRequests++
    requestBodies.push(route.request().postData() ?? '')
    const result = treadRequests === 1
      ? {
          inner_mm: null,
          center_mm: 4.8,
          outer_mm: null,
          minimum_mm: 4.8,
          status: 'ok',
          confidence: 0.62,
          failed_zones: {
            inner: 'No one-euro coin circle detected.',
            outer: 'No readable coin ring detected.',
          },
        }
      : {
          inner_mm: 4.7,
          center_mm: 4.8,
          outer_mm: 4.6,
          minimum_mm: 4.6,
          status: 'ok',
          confidence: 0.91,
        }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mock: false,
        filenames: ['inner.png', 'center.png', 'outer.png'],
        result,
      }),
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: /nova inspecci/i }).click()
  await page.getByRole('textbox', { name: /matrícula/i }).fill('1234 BBC')
  await page.getByRole('button', { name: /passar als pneum/i }).click()
  await page.getByRole('button', { name: /fotografiar roda/i }).click()
  await page.getByRole('tab', { name: /dibuix/i }).click()

  for (const name of ['inner.png', 'center.png', 'outer.png']) {
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Galeria' }).click()
    await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: PNG_1PX })
  }

  const notice = page.getByRole('status').filter({ hasText: 'Roda DE · Davantera esquerra' })
  await expect(notice).toContainText('zones interior i exterior')
  await notice.getByRole('button', { name: 'Repetir les fotos' }).click()

  await expect(page.getByRole('button', { name: 'Repetir interior' })).toBeVisible()
  let chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Galeria' }).click()
  await (await chooser).setFiles({ name: 'inner-2.png', mimeType: 'image/png', buffer: PNG_1PX })
  await expect.poll(() => treadRequests).toBe(1)

  await expect(page.getByRole('button', { name: 'Repetir exterior' })).toBeVisible()
  chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Galeria' }).click()
  await (await chooser).setFiles({ name: 'outer-2.png', mimeType: 'image/png', buffer: PNG_1PX })

  await expect.poll(() => treadRequests).toBe(2)
  expect(requestBodies[1]).toContain('inner-2.png')
  expect(requestBodies[1]).toContain('center.png')
  expect(requestBodies[1]).toContain('outer-2.png')
  await expect(page.getByRole('status').filter({ hasText: 'Roda DE · Davantera esquerra' }))
    .toContainText("La reanàlisi del dibuix s'ha completat")
})

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
