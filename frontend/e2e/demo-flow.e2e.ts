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

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
