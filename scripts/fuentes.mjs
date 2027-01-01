// Biblioteca de fuentes: las familias de Google Fonts publicadas en Fontsource con licencia OFL y letras latinas.
//   node scripts/fuentes.mjs                  descarga a fuentes/ las que falten y verifica cada una
//   node scripts/fuentes.mjs --recomendadas   solo las recomendadas (pruebas y versiones portátiles)
//   node scripts/fuentes.mjs --actualizar     vuelve a crear el catálogo con las versiones actuales
//   node scripts/fuentes.mjs --filtros        renueva solo popularidad y estilos, sin tocar las versiones
// Los archivos no se guardan en Git. fuentes.lock.json fija la versión y la huella SHA-256 de cada uno.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'

const raiz = new URL('../', import.meta.url)
const LOCK = new URL('scripts/fuentes.lock.json', raiz)
const CATALOGO = new URL('src/fuentes.json', raiz)
const LICENCIAS = new URL('src/fuentes-licencias.json', raiz)
const CARPETA = new URL('fuentes/', raiz)

const huella = (datos) => createHash('sha256').update(datos).digest('base64')
async function pedir(url) {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (r.ok) return r
      if (r.status === 404 || intento > 5) throw Object.assign(Error(r.status + ' en ' + url), { fin: true })
    } catch (err) {
      if (err.fin || intento > 5) throw err
    }
    await new Promise((s) => setTimeout(s, 700 * intento))
  }
}
/** Varias tareas a la vez, con un límite para no saturar el servicio. */
async function enParalelo(lista, limite, tarea) {
  const cola = [...lista]
  await Promise.all(
    Array.from({ length: limite }, async () => {
      while (cola.length) await tarea(cola.shift())
    }),
  )
}
const cercano = (pesos, meta) => pesos.reduce((a, b) => (Math.abs(b - meta) < Math.abs(a - meta) ? b : a))

async function actualizar() {
  const todas = await (await pedir('https://api.fontsource.org/v1/fonts')).json()
  const aptas = todas.filter(
    (f) =>
      f.type === 'google' && f.license === 'OFL-1.1' && f.category !== 'icons' && f.subsets.includes('latin'),
  )
  const catalogo = []
  const lock = {}
  const licencias = {}
  const omitidas = []
  let hechas = 0
  await enParalelo(aptas, 14, async (f) => {
    try {
      const listar = async (paquete) => {
        const { version } = await (
          await pedir(`https://data.jsdelivr.com/v1/packages/npm/${paquete}/resolved`)
        ).json()
        const { files } = await (
          await pedir(`https://data.jsdelivr.com/v1/packages/npm/${paquete}@${version}?structure=flat`)
        ).json()
        return { base: `${paquete}@${version}`, files: new Map(files.map((x) => [x.name, x])) }
      }
      const archivos = {}
      let paquete
      let pesos
      if (f.variable) {
        paquete = await listar('@fontsource-variable/' + f.id)
        const nombre = `/files/${f.id}-latin-wght-normal.woff2`
        if (paquete.files.has(nombre)) {
          archivos[f.id + '.woff2'] = nombre
          pesos = [Math.min(...f.weights), Math.max(...f.weights)].join('-')
        }
      }
      if (!pesos) {
        // Fuente fija: un peso normal y, si existe, una negrita real.
        paquete = await listar('@fontsource/' + f.id)
        const normal = cercano(f.weights, 400)
        const negrita = f.weights.some((w) => w >= 600) ? cercano(f.weights, 700) : 0
        pesos = [...new Set([normal, negrita].filter(Boolean))].map((w) => {
          archivos[`${f.id}-${w}.woff2`] = `/files/${f.id}-latin-${w}-normal.woff2`
          return w
        })
        pesos = pesos.join(',')
      }
      const texto = await (await pedir(`https://cdn.jsdelivr.net/npm/${paquete.base}/LICENSE`)).text()
      const corte = texto.search(/This Font Software is licensed under the SIL Open Font License/i)
      if (corte < 0) throw Error('licencia distinta')
      const a = {}
      for (const [local, remoto] of Object.entries(archivos)) {
        const info = paquete.files.get(remoto)
        if (!info) throw Error('falta ' + remoto)
        a[local] = [remoto, info.hash]
      }
      catalogo.push([f.id, f.family, f.category, pesos])
      lock[f.id] = { de: paquete.base, a }
      licencias[f.id] = texto.slice(0, corte).trim()
    } catch (err) {
      omitidas.push(f.id + ': ' + err.message)
    }
    if (++hechas % 200 === 0) console.log(hechas + ' de ' + aptas.length)
  })
  const orden = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))
  const lineas = (partes, abre, cierra) => abre + '\n' + partes.join(',\n') + '\n' + cierra + '\n'
  const objeto = (o) =>
    lineas(
      Object.entries(orden(o)).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)),
      '{',
      '}',
    )
  catalogo.sort((a, b) => a[1].localeCompare(b[1], 'es'))
  await writeFile(
    CATALOGO,
    lineas(
      catalogo.map((x) => JSON.stringify(x)),
      '[',
      ']',
    ),
  )
  await writeFile(LOCK, objeto(lock))
  await writeFile(LICENCIAS, objeto(licencias))
  console.log(`Catálogo: ${catalogo.length} fuentes. Omitidas: ${omitidas.length}`)
  for (const x of omitidas) console.log('  ' + x)
}

async function descargar(soloRecomendadas) {
  const lock = JSON.parse(await readFile(LOCK, 'utf8'))
  const elegidas = soloRecomendadas
    ? JSON.parse(await readFile(new URL('src/fuentes-recomendadas.json', raiz), 'utf8'))
    : Object.keys(lock)
  await mkdir(CARPETA, { recursive: true })
  const tareas = elegidas.flatMap((id) => {
    if (!lock[id]) throw Error('No está en el catálogo: ' + id)
    return Object.entries(lock[id].a).map(([local, [remoto, sha]]) => ({
      local,
      sha,
      url: `https://cdn.jsdelivr.net/npm/${lock[id].de}${remoto}`,
    }))
  })
  let nuevas = 0
  await enParalelo(tareas, 16, async ({ local, sha, url }) => {
    const destino = new URL(local, CARPETA)
    const actual = await readFile(destino).catch(() => null)
    if (actual && huella(actual) === sha) return
    const datos = Buffer.from(await (await pedir(url)).arrayBuffer())
    if (huella(datos) !== sha) throw Error('El archivo no coincide con su huella: ' + local)
    // Se escribe aparte y se renombra: una descarga cortada no deja un archivo a medias.
    const temporal = new URL(local + '.parcial', CARPETA)
    await writeFile(temporal, datos)
    await rename(temporal, destino)
    nuevas++
  })
  console.log(`Fuentes listas: ${tareas.length} archivos (${nuevas} descargados).`)
}

// Estilos en español a partir de las etiquetas de Google Fonts: [código, [etiqueta, puntaje mínimo], …].
// Los códigos se explican en src/fuentes.ts.
const ESTILOS = [
  [
    'e',
    ['/Expressive/Sophisticated', 40],
    ['/Expressive/Fancy', 50],
    ['/Script/Formal', 50],
    ['/Serif/Didone', 50],
  ],
  ['p', ['/Expressive/Business', 80]],
  ['m', ['/Expressive/Futuristic', 50], ['/Expressive/Innovative', 50], ['/Sans/Geometric', 60]],
  ['a', ['/Expressive/Happy', 50], ['/Expressive/Cute', 50], ['/Sans/Rounded', 50]],
  ['d', ['/Expressive/Playful', 50], ['/Theme/Wacky', 50], ['/Expressive/Childlike', 60]],
  ['c', ['/Expressive/Vintage', 80], ['/Serif/Old Style Garalde', 50], ['/Serif/Transitional', 60]],
  ['l', ['/Expressive/Loud', 75]],
  ['h', ['/Script/Handwritten', 50], ['/Theme/Brush', 50]],
  ['t', ['/Theme/Techno', 50], ['/Theme/Pixel', 50], ['/Expressive/Futuristic', 75]],
  [
    'r',
    ['/Theme/Art Deco', 50],
    ['/Theme/Art Nouveau', 50],
    ['/Theme/Woodtype', 50],
    ['/Theme/Medieval', 50],
    ['/Theme/Blackletter', 50],
    ['/Theme/Distressed', 50],
  ],
  ['s', ['/Slab/Humanist', 50], ['/Slab/Clarendon', 50], ['/Slab/Geometric', 50]],
  // No son letras para leer: códigos de barras, símbolos y tachados.
  ['x', ['/Special use/Barcode', 50], ['/Special use/Symbols', 50], ['/Special use/Redaction', 50]],
]
async function filtros() {
  const catalogo = JSON.parse(await readFile(CATALOGO, 'utf8'))
  const texto = await (await pedir('https://fonts.google.com/metadata/fonts')).text()
  const metadatos = JSON.parse(texto.slice(texto.indexOf('{'))).familyMetadataList
  const lugar = new Map(metadatos.map((f) => [f.family, f.popularity]))
  const csv = await (
    await pedir('https://raw.githubusercontent.com/google/fonts/main/tags/all/families.csv')
  ).text()
  const etiquetas = new Map()
  for (const linea of csv.split('\n')) {
    const partes = linea.trim().split(',')
    if (partes.length < 4) continue
    const familia = partes[0].replaceAll('"', '')
    if (!etiquetas.has(familia)) etiquetas.set(familia, {})
    etiquetas.get(familia)[partes.at(-2)] = Number(partes.at(-1))
  }
  const datos = catalogo.map(([id, nombre]) => {
    const t = etiquetas.get(nombre) || {}
    const codigos = ESTILOS.filter(([, ...reglas]) => reglas.some(([k, min]) => t[k] >= min)).map(([c]) => c)
    return JSON.stringify(id) + ':' + JSON.stringify([lugar.get(nombre) ?? 9999, codigos.join('')])
  })
  await writeFile(new URL('src/fuentes-filtros.json', raiz), '{\n' + datos.join(',\n') + '\n}\n')
  console.log(`Filtros: ${datos.length} fuentes.`)
}

const orden = process.argv[2]
if (orden === '--actualizar') {
  await actualizar()
  await filtros()
} else if (orden === '--filtros') await filtros()
else await descargar(orden === '--recomendadas')
