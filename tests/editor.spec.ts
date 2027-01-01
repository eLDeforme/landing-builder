import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'

const site = (page: Page) => page.frameLocator('iframe')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tab = (page: Page, title: string) => page.locator('.rail').getByTitle(title, { exact: true }).click()
async function download(page: Page, fn: () => Promise<unknown>) {
  const pending = page.waitForEvent('download', { timeout: 8000 })
  await fn()
  const dl = await pending
  return readFile(await dl.path())
}
async function exportZip(page: Page, update = false) {
  await button(page, 'Exportar ZIP').click()
  if (update) await page.getByLabel('Tipo de publicación').selectOption('update')
  const data = await download(page, () => button(page, 'Descargar ZIP').click())
  await expect(page.getByText('ZIP preparado para Enhance')).toBeVisible()
  return unzipSync(data)
}
test.beforeEach(async ({ page, baseURL }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.goto(baseURL!)
  await expect(site(page).locator('h1')).toContainText('Patagonia')
})

test('Edita, ordena y oculta secciones, deshace y conserva el proyecto', async ({ page }) => {
  const frame = site(page)
  await expect(frame.locator('.hero img')).toHaveJSProperty('complete', true)
  expect(
    await frame.locator('.hero img').evaluate((img) => (img as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(1000)
  await button(page, 'Portada').click()
  const title = page.getByRole('textbox', { name: 'Título', exact: true })
  await title.fill('Hola <em>mundo</em> & Chile')
  await expect(frame.locator('h1')).toHaveText('Hola <em>mundo</em> & Chile')
  await expect(frame.locator('h1 em')).toHaveCount(0)
  await page.locator('.back').click()
  await button(page, 'Ocultar Portada').click()
  await expect(frame.locator('h1')).toHaveCount(0)
  await button(page, 'Deshacer').click()
  await expect(frame.locator('h1')).toHaveCount(1)
  const move = page.locator('.section-row .drag').nth(2)
  await move.focus()
  await page.keyboard.press('Space')
  await page.waitForTimeout(120)
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(250)
  await page.keyboard.press('Space')
  await expect(frame.locator('section').nth(1)).toHaveClass(/about/)
  await button(page, 'Añadir sección').click()
  await page.locator('.section-row.add').filter({ hasText: 'Beneficios' }).click()
  await expect(frame.locator('.benefits')).toHaveCount(1)
  await tab(page, 'Negocio')
  await page.getByLabel('Nombre del negocio').fill('Río Claro')
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible()
  await page.reload()
  await expect(site(page).locator('.header .brand')).toContainText('Río Claro')
  const data = await download(page, () => button(page, 'Guardar archivo .landing').click())
  const copy = JSON.parse(data.toString())
  expect(copy.company.name).toEqual('Río Claro')
  expect(copy.sections[2].kind).toEqual('about')
  await page.locator('.project-title').click()
  await button(page, 'Nuevo').click()
  await page.getByLabel('Nombre del nuevo proyecto').fill('Taller')
  await button(page, 'Crear proyecto').click()
  await expect(frame.locator('.header .brand')).toContainText('Taller')
  await page.locator('.project-title').click()
  await page
    .getByLabel('Importar proyecto')
    .setInputFiles({ name: 'proyecto.landing', mimeType: 'application/json', buffer: data })
  await expect(frame.locator('.header .brand')).toContainText('Río Claro')
})

test('Exporta instalación y actualización independientes sin secretos', async ({ page }) => {
  await tab(page, 'SEO')
  await page.getByLabel('URL pública').fill('https://ejemplo.test/')
  const files = await exportZip(page)
  const key = await page.getByLabel('Clave de instalación').inputValue()
  const path = 'landing_private/'
  expect(key).toHaveLength(40)
  expect(JSON.parse(strFromU8(files[path + 'installation.json'])).keyHash).toBe(
    createHash('sha256').update(key).digest('hex'),
  )
  for (const k of [
    'public_html/.htaccess',
    'public_html/index.html',
    'public_html/api/instalar.php',
    'public_html/api/token.php',
    'public_html/api/contacto.php',
    'public_html/sitemap.xml',
    path + '.htaccess',
    path + 'form.json',
    path + 'PHPMailer/src/SMTP.php',
  ])
    expect(files[k]?.length, k).toBeGreaterThan(16)
  expect(files[path + 'config.json']).toBeUndefined()
  for (const file of Object.values(files)) expect(Buffer.from(file).includes(key)).toBe(false)
  expect(strFromU8(files['public_html/index.html'])).not.toContain('data:image/')
  await button(page, 'Listo').click()
  const update = await exportZip(page, true)
  expect(update['public_html/api/instalar.php']).toBeUndefined()
  expect(update[path + 'installation.json']).toBeUndefined()
  expect(update[path + 'config.json']).toBeUndefined()
  expect(update['public_html/api/contacto.php'].length).toBeGreaterThan(500)
})

test('Simula el formulario condicional y ofrece WhatsApp sin tráfico de red', async ({ page }) => {
  const frame = site(page)
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/') || r.url().startsWith('https://')) outgoing.push(r.url())
  })
  await tab(page, 'Formulario')
  await button(page, 'Agregar campo').click()
  await page.getByRole('textbox', { name: 'Etiqueta', exact: true }).fill('Participantes')
  await page.getByLabel('Tipo de campo').selectOption('number')
  await page.getByLabel('Mostrar según').selectOption({ label: 'Nombre' })
  await page.getByLabel('Respuesta exacta').fill('Flor')
  await page.getByRole('combobox', { name: 'Acción', exact: true }).selectOption('whatsapp')
  await tab(page, 'WhatsApp')
  await page.getByLabel('Número principal').fill('+56 9 1234 5678')
  await page.getByLabel('Botón flotante').check()
  await frame.getByRole('button', { name: 'Abrir WhatsApp' }).click()
  await expect(frame.locator('.lb-status')).toContainText('Vista previa')
  await frame.locator('.lb-close').click()
  await expect(frame.getByLabel('Participantes')).toBeHidden()
  await frame.getByLabel('Nombre').fill('Flor')
  await expect(frame.getByLabel('Participantes')).toBeVisible()
  await frame.getByLabel('Correo electrónico').fill('flor@example.org')
  await frame.getByLabel('Mensaje').fill('Me gustaría recibir información.')
  await frame.getByLabel('Acepto').check()
  await frame.getByRole('button', { name: 'Consultar disponibilidad' }).click()
  await expect(frame.locator('.result')).toContainText('Simulación')
  await expect(frame.locator('.result a')).toHaveAttribute('href', /^https:\/\/wa.me\/56912345678/)
  expect(outgoing).toEqual([])
})

test('Bloquea redirecciones inválidas y deja el PDF fuera del directorio web', async ({ page }) => {
  await tab(page, 'Formulario')
  const action = page.getByRole('combobox', { name: 'Acción', exact: true })
  await action.selectOption('redirect')
  await page.getByLabel('URL de destino').fill('http://example.com')
  await button(page, 'Exportar ZIP').click()
  await expect(button(page, 'Descargar ZIP')).toBeDisabled()
  await button(page, 'Cerrar').click()
  await action.selectOption('download')
  const bytes = Buffer.from('%PDF-1.4\n%%EOF')
  await page
    .getByLabel('Archivo PDF')
    .setInputFiles({ name: 'recurso.pdf', mimeType: 'application/pdf', buffer: bytes })
  await expect(page.getByText('recurso.pdf', { exact: true })).toBeVisible()
  const files = await exportZip(page)
  expect(Buffer.from(files['landing_private/recurso.pdf']).equals(bytes)).toBe(true)
  expect(Object.keys(files).some((k) => k.startsWith('public_html/') && k.endsWith('.pdf'))).toBe(false)
})

test('Página exportada funciona aislada y el envío no se confirma antes de la respuesta SMTP', async ({
  page,
}) => {
  const files = await exportZip(page)
  const contentTypes: Record<string, string> = {
    js: 'text/javascript',
    css: 'text/css',
    html: 'text/html',
    webp: 'image/webp',
    woff2: 'font/woff2',
  }
  let failed = true
  let requests = 0
  await page.route('https://landing.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/token.php') return route.fulfill({ json: { ok: true, token: 'for-test' } })
    if (path === '/api/contacto.php') {
      requests++
      const data = route.request().postDataJSON()
      expect(data.token).toBe('for-test')
      expect(Object.values(data.fields)).toContain('flor@example.org')
      return failed
        ? route.fulfill({ status: 503, json: { ok: false, error: 'Vuelve a intentarlo' } })
        : route.fulfill({ json: { ok: true } })
    }
    const body = files['public_html' + path]
    return body
      ? route.fulfill({ body: Buffer.from(body), contentType: contentTypes[path.split('.').pop()!] })
      : route.abort()
  })
  await page.goto('https://landing.test/index.html')
  await page.getByLabel('Nombre').fill('Flor')
  await page.getByLabel('Correo electrónico').fill('flor@example.org')
  await page.getByLabel('Mensaje').fill('Prueba')
  await page.getByLabel('Acepto').check()
  await button(page, 'Consultar disponibilidad').click()
  await expect(page.getByRole('alert')).toHaveText('Vuelve a intentarlo')
  await expect(page.getByLabel('Nombre')).toHaveValue('Flor')
  failed = false
  await button(page, 'Consultar disponibilidad').click()
  await expect(page.locator('.result')).toBeVisible()
  expect(requests).toBe(2)
})

test('Crea una página para un negocio y reutiliza recursos sin modificar el original', async ({ page }) => {
  const frame = site(page)
  await page.locator('.project-title').click()
  await button(page, 'Nuevo').click()
  await page.getByLabel('Nombre del nuevo proyecto').fill('Taller Las Palmas')
  await page.getByLabel('Plantilla', { exact: true }).selectOption('conversion')
  await button(page, 'Crear proyecto').click()
  await expect(frame.locator('h1')).toHaveText('Taller Las Palmas')
  await expect(frame.locator('section').nth(1)).toHaveClass(/form/)
  await expect(frame.locator('body')).not.toContainText('Patagonia')
  await expect(frame.locator('img')).toHaveCount(0)
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible()

  async function recursos() {
    await tab(page, 'Recursos')
    await page.getByLabel('Origen').selectOption({ label: 'Refugio Austral' })
    await expect(page.locator('.media-grid img')).toHaveCount(4)
  }
  await recursos()
  await button(page, 'Aplicar diseño').click()
  await expect(frame.locator('#site')).toHaveCSS('--primary', '#25483e')
  await page.locator('.media-grid').getByRole('button', { name: 'Portada' }).first().click()
  await expect(frame.locator('.hero img')).toBeVisible()
  await recursos()
  await button(page, 'Experiencia').click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Nuestro taller')
  await expect(frame.locator('.about h2')).toHaveText('Nuestro taller')
  const copy = await download(page, () => button(page, 'Guardar archivo .landing').click())
  const saved = JSON.parse(copy.toString())
  expect(saved.company.address).toBe('')
  expect(saved.sections.find((s: { kind: string }) => s.kind === 'hero').image).toBe('@patagonia')
  expect(saved.sections.at(-1).kind).toBe('footer')
  await page.locator('.project-title').click()
  await page.locator('.entry').filter({ hasText: 'Refugio Austral' }).click()
  await expect(frame.locator('.about h2')).toHaveText('El sur, a tu ritmo')
})

test('Al desactivar acciones se omiten sus destinos y al ocultar el formulario se exporta una web estática', async ({
  page,
}) => {
  await tab(page, 'Formulario')
  const action = page.getByRole('combobox', { name: 'Acción', exact: true })
  await action.selectOption('redirect')
  const oldUrl = 'https://ejemplo.test/recurso-anterior'
  await page.getByLabel('URL de destino').fill(oldUrl)
  await action.selectOption('whatsapp')
  await tab(page, 'WhatsApp')
  await page.getByLabel('Número principal').fill('56999991234')
  const installed = await exportZip(page)
  const html = strFromU8(installed['public_html/index.html'])
  expect(html).toContain('56999991234')
  expect(html).not.toContain(oldUrl)
  await button(page, 'Listo').click()
  await tab(page, 'Secciones')
  await button(page, 'Ocultar Contacto').click()
  const files = await exportZip(page)
  const staticHtml = strFromU8(files['public_html/index.html'])
  expect(staticHtml).not.toContain('56999991234')
  expect(staticHtml).not.toContain('data-contact')
  expect(
    Object.keys(files).some((k) => k.startsWith('landing_private/') || k.startsWith('public_html/api/')),
  ).toBe(false)
  await expect(page.getByLabel('Clave de instalación')).toHaveCount(0)
})

test('La carga de una foto conserva las ediciones realizadas mientras se procesa', async ({ page }) => {
  await button(page, 'Portada').click()
  await button(page, 'Quitar imagen').click()
  await expect(page.locator('.photo-upload img')).toHaveCount(0)
  await page.evaluate(() => {
    const decode = window.createImageBitmap.bind(window)
    const pending = new Promise<void>((resolve) =>
      window.addEventListener('continuar-foto', () => resolve(), { once: true }),
    )
    window.createImageBitmap = async (image: ImageBitmapSource) => {
      await pending
      return decode(image)
    }
  })
  await page.locator('.photo-upload input').setInputFiles('src/assets/lago.webp')
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Texto editado durante la carga')
  await page.evaluate(() => window.dispatchEvent(new Event('continuar-foto')))
  await expect(page.locator('.photo-upload img')).toHaveAttribute('src', /^data:image\/webp;base64,/)
  await expect(site(page).locator('h1')).toHaveText('Texto editado durante la carga')
  const saved = JSON.parse(
    (await download(page, () => button(page, 'Guardar archivo .landing').click())).toString(),
  )
  expect(saved.sections[1].title).toBe('Texto editado durante la carga')
  expect(saved.sections[1].image).toMatch(/^data:image\/webp;base64,/)
})

// Fondo de prueba: un patrón válido junto a todo lo que el limpiador debe eliminar.
const hostileSvg = `<?xml version="1.0"?><!-- Creado con un programa --><svg xmlns="http://www.w3.org/2000/svg"
 xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:ink="http://ink.test/" width="40" height="20" ink:nota="x" onload="alert(1)">
 <script>alert(2)</script><style>@import url(https://malo.test/a.css); .a{fill:#f00;mask:url(https://malo.test/m)}</style>
 <foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(3)"/></body></foreignObject>
 <defs><linearGradient id="g"><stop stop-color="#0a0"/></linearGradient></defs>
 <a xlink:href="javascript:alert(4)"><rect id="r" class="a" width="20" height="20" onclick="alert(5)"/></a>
 <image href="https://malo.test/espia.png" width="1" height="1"/><rect x="20" width="20" height="20" fill="url(#g)"/>
 <use href="#r"/><set attributeName="href" to="https://malo.test"/></svg>`
const upload = (page: Page, label: string) =>
  page.locator('.ctrl').filter({ hasText: label }).locator('input[type=file]')

test('Usa un SVG como fondo, lo limpia y lo publica como vector', async ({ page }) => {
  await button(page, 'Experiencia').click()
  await upload(page, 'Imagen de fondo').setInputFiles({
    name: 'patron.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(hostileSvg),
  })
  const backdrop = site(page).locator('.about .backdrop')
  await expect(backdrop).toHaveCSS('background-size', 'cover')
  await page.getByLabel('Ajuste del fondo').selectOption('tile')
  await page.getByLabel('Tamaño del patrón (px)', { exact: true }).fill('80')
  await page.getByLabel('Opacidad del fondo (%)', { exact: true }).fill('40')
  await expect(backdrop).toHaveCSS('background-size', '80px auto')
  await expect(backdrop).toHaveCSS('opacity', '0.4')
  const files = await exportZip(page)
  const name = Object.keys(files).find((k) => k.endsWith('.svg'))!
  const svg = strFromU8(files[name])
  expect(svg).not.toMatch(
    /script|foreignObject|alert|malo\.test|@import|ink:nota|Creado|<set|onload|onclick/i,
  )
  // Conserva lo que sí forma parte del dibujo y añade el viewBox que faltaba.
  expect(svg).toContain('viewBox="0 0 40 20"')
  expect(svg).toContain('url(#g)')
  expect(svg).toContain('href="#r"')
  // La página publicada se abre aparte, sin acceso a los recursos del editor.
  const published = await page.context().newPage()
  const wrong: string[] = []
  await published.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const file = files['public_html' + (url.pathname === '/' ? '/index.html' : url.pathname)]
    if (url.hostname !== 'landing.test' || !file) {
      wrong.push(url.href)
      return route.abort()
    }
    const type = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' }
    const ext = url.pathname === '/' ? 'html' : url.pathname.split('.').pop()!
    return route.fulfill({ body: Buffer.from(file), contentType: type[ext as keyof typeof type] })
  })
  const loaded = published.waitForResponse((r) => r.url().includes('.svg'))
  await published.goto('https://landing.test/')
  expect((await loaded).ok()).toBe(true)
  await expect(published.locator('.about .backdrop')).toHaveCSS('background-image', /foto-\d+\.svg\?v=/)
  expect(wrong).toEqual([])
})

test('Acepta SVG como logotipo y rechaza archivos dañados o sin medidas', async ({ page }) => {
  await tab(page, 'Negocio')
  const logo = (body: string) =>
    upload(page, 'Logotipo').setInputFiles({
      name: 'logo.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(body),
    })
  await logo('<svg xmlns="http://www.w3.org/2000/svg"><g>')
  await expect(page.getByText('El SVG está dañado')).toBeVisible()
  await logo('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h9"/></svg>')
  await expect(page.getByText('El SVG no indica su tamaño')).toBeVisible()
  await logo('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30"><path d="M0 0h60v30z"/></svg>')
  const img = site(page).locator('.header .brand img')
  await expect(img).toHaveJSProperty('naturalWidth', 60)
})

test('Abre proyectos anteriores a los fondos y borra copias del navegador', async ({ page }) => {
  const old = JSON.parse(
    (await download(page, () => button(page, 'Guardar archivo .landing').click())).toString(),
  )
  for (const s of old.sections) for (const k of ['bgImage', 'bgMode', 'bgOpacity', 'bgSize']) delete s[k]
  old.company.name = 'Proyecto antiguo'
  old.name = 'Antiguo'
  await page.locator('.project-title').click()
  await page.getByLabel('Importar proyecto').setInputFiles({
    name: 'antiguo.landing',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(old)),
  })
  await expect(site(page).locator('.header .brand')).toContainText('Proyecto antiguo')
  await expect(site(page).locator('.backdrop')).toHaveCount(0)
  page.on('dialog', (dialog) => dialog.accept())
  await page.locator('.project-title').click()
  await button(page, 'Eliminar Refugio Austral').click()
  await expect(page.locator('.local-list .entry')).toHaveCount(1)
  await page.reload()
  await page.locator('.project-title').click()
  await expect(page.locator('.local-list .entry')).toHaveCount(1)
})

test('Borra el proyecto abierto, guarda una copia de todos y vacía el navegador', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept())
  const title = page.locator('.project-title')
  await title.click()
  await button(page, 'Duplicar').click()
  await button(page, 'Crear proyecto').click()
  await expect(title).toContainText('(copia)')
  await title.click()
  await expect(page.locator('.local-list .entry')).toHaveCount(2)
  await button(page, 'Eliminar Refugio Austral (copia)').click()
  await expect(title).toHaveText('Refugio Austral')
  await title.click()
  await expect(page.locator('.local-list .entry')).toHaveCount(1)
  await button(page, 'Borrar todos mis proyectos').click()
  const copies = unzipSync(await download(page, () => button(page, 'Descargar copia de todos').click()))
  expect(Object.keys(copies)).toEqual(['1-refugio-austral.landing'])
  expect(JSON.parse(strFromU8(copies['1-refugio-austral.landing'])).name).toBe('Refugio Austral')
  await button(page, 'Borrar todos').click()
  await expect(title).toHaveText('Mi proyecto')
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible()
  await page.reload()
  await title.click()
  await expect(page.locator('.local-list .entry')).toHaveText(['Mi proyecto'])
})

test('Publica una versión para celular de las fotos y reduce las tarjetas', async ({ page }) => {
  const files = await exportZip(page)
  const html = strFromU8(files['public_html/index.html'])
  const small = Object.keys(files).filter((k) => k.endsWith('-m.webp'))
  expect(small).toHaveLength(4)
  for (const k of small) {
    expect(files[k].length).toBeLessThan(files[k.replace('-m.', '.')].length * 0.8)
    expect(html).toContain(`srcset="${k.replace('public_html/', '')}?v=`)
  }
  await button(page, 'Listo').click()
  await button(page, 'Cabañas').click()
  await page.locator('.photo-upload input').first().setInputFiles('src/assets/lago.webp')
  await expect(page.locator('.photo-upload img').first()).toHaveJSProperty('naturalWidth', 1000)
})

/** Grupo desplegable del panel «Diseño», por su título exacto. */
const grupo = (page: Page, titulo: string) =>
  page
    .locator('details.group')
    .filter({ has: page.locator('summary span').getByText(titulo, { exact: true }) })

test('El diseño global llega a toda la página y cada sección puede cambiarlo', async ({ page }) => {
  await tab(page, 'Diseño')
  const estilo = (selector: string, prop: string) =>
    site(page)
      .locator(selector)
      .first()
      .evaluate((el, p) => {
        const css = el.ownerDocument.defaultView!.getComputedStyle(el)
        return p === 'fontWeight' || p === 'color' || p === 'backgroundColor'
          ? css[p]
          : (parseFloat(css[p as 'letterSpacing']) / parseFloat(css.fontSize)).toFixed(3)
      }, prop)
  // Sin tocar nada se conserva el aspecto original.
  expect(await estilo('.about h2', 'letterSpacing')).toBe('-0.048')
  expect(await estilo('.about h2', 'lineHeight')).toBe('1.070')
  expect(await estilo('.about p', 'lineHeight')).toBe('1.500')

  const titulos = grupo(page, 'Títulos')
  await titulos.locator('summary').click()
  await titulos.getByLabel('Espacio entre letras de títulos (%)', { exact: true }).fill('10')
  // También se puede escribir el valor, con coma decimal.
  const escrito = titulos.getByLabel('Valor de Espacio entre líneas de títulos')
  await escrito.fill('1,4')
  await escrito.press('Enter')
  await grupo(page, 'Textos').locator('summary').click()
  await grupo(page, 'Textos').getByLabel('Espacio entre líneas de textos', { exact: true }).fill('2')
  await expect.poll(() => estilo('.about h2', 'letterSpacing')).toBe('0.100')
  expect(await estilo('.about h2', 'lineHeight')).toBe('1.400')
  expect(await estilo('.about p', 'lineHeight')).toBe('2.000')

  // Una sección reemplaza solo lo suyo y se abre también con doble clic en la vista previa.
  const about = grupo(page, 'Experiencia')
  await about.locator('summary').click()
  await about.getByLabel('Espacio entre letras de títulos (%)', { exact: true }).fill('20')
  await about.getByLabel('Hexadecimal de Color de fondo').fill('#102030')
  await about.getByLabel('Grosor de títulos').selectOption('800')
  await expect.poll(() => estilo('.about h2', 'letterSpacing')).toBe('0.200')
  expect(await estilo('.about h2', 'fontWeight')).toBe('800')
  expect(await estilo('.about', 'backgroundColor')).toBe('rgb(16, 32, 48)')
  // Con un fondo oscuro el texto pasa a claro sin pedirlo.
  expect(await estilo('.about p', 'color')).toBe('rgb(255, 255, 255)')
  expect(await estilo('.hero h1', 'letterSpacing')).toBe('0.094')
  await expect(about.locator('summary')).toContainText('3 cambios')
  const files = await exportZip(page)
  expect(strFromU8(files['public_html/index.html'])).toContain('--title-tracking:0.2em')

  await page.keyboard.press('Escape')
  await about.getByRole('button', { name: 'Usar el valor global: Espacio entre letras' }).click()
  await expect.poll(() => estilo('.about h2', 'letterSpacing')).toBe('0.100')
  await about.getByRole('button', { name: 'Volver todo al diseño global' }).click()
  await expect.poll(() => estilo('.about', 'backgroundColor')).not.toBe('rgb(16, 32, 48)')
  // Con «Diseño» abierto, el doble clic en la vista previa abre el diseño de esa sección.
  await site(page).locator('.hero h1').dblclick()
  await expect(about).not.toHaveAttribute('open')
  await expect(page.locator('details.group.section[open]')).toHaveCount(1)
})

test('Filtra las fuentes por tipo y estilo, las ordena y guarda favoritas', async ({ page }) => {
  await tab(page, 'Diseño')
  await grupo(page, 'Títulos').locator('summary').click()
  await page.getByRole('button', { name: /^Fuente de títulos/ }).click()
  const modal = page.getByRole('dialog', { name: 'Fuente de títulos' })
  const total = async () => Number((await modal.getByRole('status').innerText()).replace(/\D/g, ''))
  const chip = (name: string) => modal.getByRole('button', { name, exact: true })
  expect(await total()).toBeLessThan(100)
  await chip('Todas').click()
  const todas = await total()
  await chip('Con serifa').click()
  const serifas = await total()
  await chip('Elegante').click()
  const elegantes = await total()
  expect(serifas).toBeLessThan(todas)
  expect(elegantes).toBeLessThan(serifas)
  // La edición portátil solo trae las recomendadas: ahí quedan pocas.
  expect(elegantes).toBeGreaterThan(1)
  await modal.getByLabel('Ordenar por').selectOption('nombre')
  const nombres = await modal
    .locator('.elegir')
    .evaluateAll((x) => x.map((b) => b.getAttribute('aria-label')!))
  expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')))
  await modal.getByRole('button', { name: 'Agregar a favoritas: ' + nombres[0], exact: true }).click()
  await chip('Limpiar filtros').click()
  await chip('Favoritas').click()
  expect(await total()).toBe(1)
  // Las favoritas siguen ahí al volver a abrir el buscador.
  await chip(nombres[0]).click()
  await page.getByRole('button', { name: /^Fuente de títulos/ }).click()
  await chip('Favoritas').click()
  await expect(chip(nombres[0])).toHaveAttribute('aria-pressed', 'true')
})

test('Elige fuentes de la biblioteca y publica solo las usadas con su licencia', async ({ page }) => {
  const externas: string[] = []
  page.on('request', (r) => {
    if (/^https:/.test(r.url())) externas.push(r.url())
  })
  await tab(page, 'Diseño')
  await grupo(page, 'Títulos').locator('summary').click()
  await page.getByRole('button', { name: /^Fuente de títulos/ }).click()
  const modal = page.getByRole('dialog', { name: 'Fuente de títulos' })
  await modal.getByLabel('Buscar por nombre').fill('playfair displ')
  await modal.getByRole('button', { name: 'Playfair Display', exact: true }).click()
  await expect(modal).toBeHidden()
  await grupo(page, 'Textos').locator('summary').click()
  await page.getByRole('button', { name: /^Fuente de textos/ }).click()
  const textos = page.getByRole('dialog', { name: 'Fuente de textos' })
  // Bebas Neue no tiene negrita: no se ofrece para textos mientras el filtro esté activo.
  await textos.getByLabel('Buscar por nombre').fill('bebas')
  await expect(textos.getByRole('button', { name: 'Bebas Neue', exact: true })).toHaveCount(0)
  await textos.getByLabel('Solo con negrita real').uncheck()
  await expect(textos.getByRole('button', { name: 'Bebas Neue', exact: true })).toBeVisible()
  await textos.getByLabel('Buscar por nombre').fill('poppins')
  await textos.getByRole('button', { name: 'Poppins', exact: true }).click()
  const cargada = (familia: string, tag: string) =>
    site(page)
      .locator(tag)
      .first()
      .evaluate(async (el, f) => {
        const doc = el.ownerDocument
        await doc.fonts.ready
        const usa = doc.defaultView!.getComputedStyle(el).fontFamily.startsWith(f)
        return usa && [...doc.fonts].some((x) => x.family === f && x.status === 'loaded')
      }, familia)
  await expect.poll(() => cargada('F-playfair-display', 'h1')).toBe(true)
  await expect.poll(() => cargada('F-poppins', '.hero p')).toBe(true)
  const files = await exportZip(page)
  const fuentes = Object.keys(files).filter((f) => f.endsWith('.woff2'))
  expect(fuentes.sort()).toEqual([
    'public_html/assets/playfair-display.woff2',
    'public_html/assets/poppins-400.woff2',
    'public_html/assets/poppins-700.woff2',
  ])
  for (const f of fuentes) expect(strFromU8(files[f].slice(0, 4)), f).toBe('wOF2')
  const css = strFromU8(files['public_html/assets/site.css'])
  expect(css).toContain('url("./playfair-display.woff2")')
  for (const [f, titular] of [
    ['F-playfair-display', /Playfair/],
    ['F-poppins', /Poppins/],
  ] as const) {
    const texto = strFromU8(files[`public_html/assets/LICENSE-${f}.txt`])
    expect(texto).toMatch(titular)
    expect(texto).toMatch(/SIL OPEN FONT LICENSE/i)
  }
  expect(externas).toEqual([])
})

test('Abre proyectos con fuentes anteriores o desconocidas', async ({ page }) => {
  const saved = await download(page, () => page.getByTitle('Guardar archivo .landing').click())
  const data = JSON.parse(saved.toString())
  // Los proyectos antiguos no tenían fuente de textos.
  delete data.design.body
  data.design.heading = 'f:no-existe'
  await page.getByTitle('Mis proyectos', { exact: true }).first().click()
  await page.locator('input[accept*=".landing"]').setInputFiles({
    name: 'viejo.landing',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await tab(page, 'Diseño')
  await grupo(page, 'Textos').locator('summary').click()
  await expect(page.getByRole('button', { name: 'Fuente de textos: DM Sans' })).toBeVisible()
  await grupo(page, 'Títulos').locator('summary').click()
  await expect(page.getByText('no está en esta versión del editor')).toBeVisible()
  await expect(site(page).locator('h1')).toContainText('Patagonia')
})
