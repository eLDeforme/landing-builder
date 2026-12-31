// Invoked by browser.py, first to export the site and then to exercise it on localhost.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const [, , folder, port] = process.argv
const editor = pathToFileURL(resolve('entrega/Landing-Builder.html')).href
const home = port ? 'http://127.0.0.1:' + port + '/' : editor
const choices = ['Opción "A" & mar', 'Sin preferencia']

async function download(page, label) {
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: label, exact: true }).click()
  return pending
}

async function exportSite(page) {
  await page.goto(editor)
  const frame = page.frameLocator('iframe')
  await frame.locator('h1').waitFor()
  const saved = await download(page, 'Guardar archivo .landing')
  const project = JSON.parse(await readFile(await saved.path(), 'utf8'))

  // Extend the example through public project import, covering all twelve field types.
  const consent = project.fields.find((field) => field.type === 'checkbox')
  const types = ['tel', 'select', 'multiselect', 'radio', 'date', 'time', 'number', 'hidden']
  for (const [index, type] of types.entries()) {
    project.fields.push({
      ...project.fields[0],
      id: 'id' + (index + 1),
      type,
      label: 'Prueba ' + type,
      required: type !== 'hidden',
      options: choices,
      placeholder: type === 'hidden' ? 'Formulario web' : '',
      condition: type === 'number' ? { fieldId: consent.id, value: 'true' } : undefined,
    })
  }
  project.seo.utm = true
  await page.locator('.project-title').click()
  await page.getByLabel('Importar proyecto').setInputFiles({
    name: 'prueba.landing',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  })
  await frame.getByLabel('Prueba tel').waitFor()

  const pdf = await page.context().newPage()
  await pdf.setContent('<h1>Guía de prueba</h1>')
  const path = join(folder, 'original.pdf')
  await pdf.pdf({ path, format: 'A4' })
  await pdf.close()
  await page.locator('.rail').getByTitle('Formulario', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Acción', exact: true }).selectOption('download')
  await page.getByLabel('Archivo PDF').setInputFiles(path)
  await page.getByText('original.pdf', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Exportar ZIP' }).click()
  const site = await download(page, 'Descargar ZIP')
  await site.saveAs(join(folder, 'site.zip'))
  const key = await page.getByLabel('Clave de instalación').inputValue()
  await writeFile(join(folder, 'key.txt'), key, { mode: 0o600 })
}

async function submitContact(page) {
  const settings = JSON.parse(readFileSync(0, 'utf8'))
  await page.goto(home + 'api/instalar.php')
  for (const [name, value] of Object.entries(settings)) {
    const input = page.locator('[name="' + name + '"]')
    if (name === 'port') await input.selectOption(value)
    else await input.fill(value)
  }
  await page.getByRole('button', { name: 'Enviar prueba y guardar' }).click()
  await expect(page.locator('h1')).toContainText('está listo')

  await page.goto(home + '?utm_source=prueba')
  const form = page.locator('form[data-contact]')
  await form.getByLabel('Nombre').fill('Ana')
  await form.getByLabel('Correo electrónico').fill('ana@example.org')
  await form.getByLabel('Mensaje').fill('Quisiera recibir información.')
  await expect(form.getByLabel('Prueba number')).toBeHidden()
  await form.getByLabel('Acepto').check()
  await form.getByLabel('Prueba number').fill('10')
  await form.getByLabel('Prueba tel').fill('912345678')
  await form.getByLabel('Prueba select').selectOption(choices[0])
  await form.getByLabel('Prueba multiselect').selectOption(choices)
  await form.getByRole('radio', { name: choices[0] }).check()
  await form.getByLabel('Prueba date').fill('2028-02-29')
  await form.getByLabel('Prueba time').fill('10:30')
  await form.locator('button[type=submit]').click()
  await expect(page.locator('.result')).toBeVisible()

  const link = page.getByRole('link', { name: 'Descargar PDF' })
  const href = await link.getAttribute('href')
  const pending = page.waitForEvent('download')
  await link.click()
  const file = await (await pending).path()
  assert.ok((await readFile(file)).equals(await readFile(join(folder, 'original.pdf'))))
  assert.equal(await page.evaluate(async (path) => (await fetch(path)).status, href), 403)
}

const browser = await chromium.launch()
try {
  const context = await browser.newContext(
    port
      ? {
          viewport: { width: 390, height: 850 },
          extraHTTPHeaders: { 'X-Test-Https': '1' },
        }
      : { viewport: { width: 1440, height: 900 } },
  )
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(home)) return route.continue()
    errors.push('Solicitud inesperada a ' + new URL(url).origin)
    return route.abort()
  })
  if (port) await submitContact(page)
  else await exportSite(page)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
