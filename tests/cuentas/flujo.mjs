// Recorre el sistema como lo harían el administrador, un usuario y un tercero sin permiso.
import assert from 'node:assert/strict'
import dns from 'node:dns'
const { WEB, MAIL, ENLACE, CAPTURAS } = process.env
// root.test solo existe en esta prueba: se resuelve aquí, sin tocar la configuración del equipo.
const original = dns.promises.lookup
const local = { address: WEB, family: 4 }
dns.promises.lookup = async (h, o) => (h === 'root.test' ? (o?.all ? [local] : local) : original(h, o))
const clasico = dns.lookup
dns.lookup = (h, o, cb) => {
  if (h !== 'root.test') return clasico(h, o, cb)
  const fin = cb || o
  return cb && o.all ? fin(null, [local]) : fin(null, WEB, 4)
}
const { chromium } = await import('@playwright/test')
const U = 'https://root.test/landing-builder/'
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP root.test ' + WEB] })
const persona = async () => {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, acceptDownloads: true })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('dialog', (d) => d.accept())
  return page
}
const ok = (texto) => console.log('ok  ' + texto)
const foto = (page, n) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${n}.png` })
const estado = async (page, ruta, opciones) => (await page.request.fetch(U + ruta, { maxRedirects: 0, ...opciones })).status()
const crearClave = async (page, enlace, clave) => {
  await page.goto(enlace)
  await page.getByLabel('Contraseña nueva').fill(clave)
  await page.getByLabel('Repítela').fill(clave)
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
}
const entrar = async (page, correo, clave) => {
  await page.goto(U + 'entrar')
  await page.getByLabel('Correo').fill(correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(clave)
  await page.getByRole('button', { name: 'Entrar' }).click()
}
const editor = (page) => page.getByRole('button', { name: 'Exportar ZIP' }).waitFor()
const correos = async () => (await (await fetch(`http://${MAIL}:8025/api/v1/messages`)).json()).messages

const nadie = await persona()
assert.equal(await estado(nadie, ''), 303)
assert.equal(await estado(nadie, 'assets/x.js'), 401)
assert.equal(await estado(nadie, 'fuentes/montserrat.woff2'), 401)
for (const r of ['usuarios', 'correo', 'cuenta']) assert.equal(await estado(nadie, r), 303)
for (const r of ['../landing_builder_private/datos/cuentas.sqlite', 'datos/cuentas.sqlite', '%2e%2e/datos/ajustes.json', '../web.php'])
  assert.doesNotMatch(await (await nadie.request.get(U + r)).text(), /SQLite format|"base"|<\?php/, r)
assert.equal(await (await nadie.request.get('https://root.test/otra')).text(), 'WORDPRESS')
ok('sin cuenta no se accede a nada y WordPress sigue igual')

const ana = await persona()
await ana.goto(ENLACE)
await foto(ana, 'crear-clave')
await ana.getByLabel('Contraseña nueva').fill('una clave larga')
await ana.getByLabel('Repítela').fill('otra clave larga')
await ana.getByRole('button', { name: 'Guardar y entrar' }).click()
await ana.getByText('Las contraseñas no coinciden').waitFor()
await crearClave(ana, ENLACE, 'clave de ana 1')
await editor(ana)
await nadie.goto(ENLACE)
await nadie.getByText('El enlace ya no sirve').waitFor()
ok('el administrador crea su contraseña y el enlace sirve una sola vez')

await ana.getByRole('button', { name: 'Exportar ZIP' }).click()
const zip = ana.waitForEvent('download')
await ana.getByRole('button', { name: 'Descargar ZIP' }).click()
assert.equal((await zip).suggestedFilename(), 'refugio-austral.zip')
await ana.getByRole('button', { name: 'Listo' }).click()
await foto(ana, 'editor')
const letra = await ana.request.get(U + 'fuentes/montserrat.woff2')
assert.equal(letra.status(), 200)
assert.equal((await letra.body()).subarray(0, 4).toString(), 'wOF2')
for (const r of ['fuentes/version.txt', 'fuentes/../nucleo.php', 'fuentes/%2e%2e/datos/ajustes.json', 'fuentes/no-existe.woff2'])
  assert.equal(await estado(ana, r), 404, r)
ok('el editor abre y exporta con la sesión, y la biblioteca de fuentes exige entrar')

await ana.getByTitle('Cuenta de Ana Pérez').click()
await ana.getByRole('link', { name: 'Usuarios' }).click()
await ana.getByLabel('Nombre').fill('Beto <b>Soto</b>')
await ana.getByLabel('Correo', { exact: true }).fill('beto@root.test')
await ana.getByRole('button', { name: 'Crear y generar enlace' }).click()
const link = ana.getByLabel('Enlace para crear contraseña')
const primero = await link.inputValue()
await foto(ana, 'usuarios')
assert.equal(await ana.locator('li b b').count(), 0)
const fila = (texto) => ana.locator('li').filter({ hasText: texto })
await fila('beto@').getByRole('button', { name: 'Generar enlace' }).click()
await ana.getByText('Enlace nuevo para').waitFor()
const segundo = await link.inputValue()
const beto = await persona()
await beto.goto(primero)
await beto.getByText('El enlace ya no sirve').waitFor()
await crearClave(beto, segundo, 'clave de beto 1')
await editor(beto)
ok('crea usuarios; un enlace nuevo anula el anterior')

assert.equal(await estado(beto, 'usuarios'), 403)
assert.equal(await estado(beto, 'correo'), 403)
await ana.goto(U + 'usuarios')
const yo = fila('ana@')
assert.equal(await yo.getByRole('button', { name: 'Eliminar' }).count(), 0)
const origen = { Origin: 'https://root.test' }
const id = await yo.locator('input[name=id]').first().inputValue()
const csrf = await yo.locator('input[name=csrf]').first().inputValue()
const orden = (form, headers = origen) => ana.request.post(U + 'usuarios', { form, headers, maxRedirects: 0 })
assert.match(await (await orden({ csrf, id, accion: 'eliminar' })).text(), /tu propia cuenta/)
assert.equal((await orden({ id, accion: 'estado' })).status(), 403)
assert.equal((await orden({ csrf, id, accion: 'estado' }, { Origin: 'https://malo.test' })).status(), 403)
ok('permisos, protección del administrador y formularios ajenos')

await ana.goto(U + 'correo')
await ana.getByLabel('Servidor SMTP').fill('mail.test')
await ana.getByLabel('Correo del buzón').fill('web@root.test')
await ana.getByLabel('Contraseña del buzón').fill('secreto-smtp')
await ana.getByRole('button', { name: 'Probar y guardar' }).click()
await ana.getByText('Correo activado').waitFor()
assert.ok(!(await ana.content()).includes('secreto-smtp'))
await ana.getByLabel('Servidor SMTP').fill('otro.test')
await ana.getByRole('button', { name: 'Probar y guardar' }).click()
await ana.getByText('Escribe la contraseña de este buzón').waitFor()
await ana.goto(U + 'usuarios')
await fila('beto@').getByRole('button', { name: 'Enviar por correo' }).click()
await ana.getByText('Enlace enviado').waitFor()
const pedir = async (correo) => {
  await nadie.goto(U + 'olvide')
  await nadie.getByLabel('Correo').fill(correo)
  await nadie.getByRole('button', { name: 'Enviar enlace' }).click()
  await nadie.getByText('Si la cuenta existe').waitFor()
}
await pedir('nadie@root.test')
await pedir('beto@root.test')
let lista = []
for (let i = 0; i < 30 && lista.length < 3; i++) {
  await new Promise((r) => setTimeout(r, 200))
  lista = await correos()
}
assert.equal(lista.length, 3)
const texto = (await (await fetch(`http://${MAIL}:8025/api/v1/message/${lista[0].ID}`)).json()).Text
assert.equal(lista[0].To[0].Address, 'beto@root.test')
const recuperado = /https:\S+clave\?c=[a-f0-9]{64}/.exec(texto)[0]
await crearClave(nadie, recuperado, 'clave de beto 2')
await editor(nadie)
assert.equal(await estado(beto, ''), 303)
ok('correo, «Olvidé mi contraseña» y cierre de las sesiones anteriores')

await beto.goto(U)
await foto(beto, 'entrar')
await entrar(beto, 'beto@root.test', 'clave de beto 1')
await beto.getByText('no coinciden').waitFor()
await entrar(beto, 'BETO@root.test', 'clave de beto 2')
await editor(beto)
await beto.goto(U + 'cuenta')
await beto.getByLabel('Contraseña actual').fill('clave de beto 2')
await beto.getByLabel('Contraseña nueva').fill('clave de beto 3')
await beto.getByLabel('Repítela').fill('clave de beto 3')
await beto.getByRole('button', { name: 'Cambiar contraseña' }).click()
await beto.getByText('Contraseña cambiada').waitFor()
await beto.getByRole('button', { name: 'Cerrar sesión' }).click()
await beto.waitForURL(U + 'entrar')
assert.equal(await estado(beto, ''), 303)
ok('entrar, cambiar la contraseña y salir')

await entrar(beto, 'beto@root.test', 'clave de beto 3')
await editor(beto)
await ana.goto(U + 'usuarios')
await fila('beto@').getByRole('button', { name: 'Desactivar' }).click()
await ana.getByText('ya no puede entrar').waitFor()
assert.equal(await estado(beto, ''), 303)
await entrar(beto, 'beto@root.test', 'clave de beto 3')
await beto.getByText('no coinciden').waitFor()
await fila('beto@').getByRole('button', { name: 'Eliminar' }).click()
await ana.getByText('Se eliminó a').waitFor()
assert.equal(await ana.locator('li').count(), 1)
ok('desactivar y eliminar cortan el acceso de inmediato')

for (let i = 0; i < 7; i++) await entrar(nadie.context().pages()[0], 'x@root.test', 'incorrecta').catch(() => {})
const extrano = await persona()
for (let i = 0; i < 7; i++) await entrar(extrano, 'ana@root.test', 'incorrecta')
await extrano.getByText('Demasiados intentos').waitFor()
ok('los intentos repetidos se bloquean')
await browser.close()
