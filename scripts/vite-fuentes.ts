import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const VIRTUAL = 'virtual:fuentes-locales'
/**
 * Entrega la biblioteca de fuentes/ al editor, sin pasarla por el empaquetado.
 * - Desarrollo: la sirve en /fuentes/.
 * - Web: la copia junto al editor, salvo que publicar.sh la suba aparte (LB_SIN_FUENTES).
 * - `--mode autonomo` (HTML portátil y escritorio): incrusta solo las recomendadas, porque no hay servidor.
 */
export function fuentes(raiz: string, base = './fuentes/'): Plugin {
  const carpeta = join(raiz, 'fuentes')
  let modo = ''
  let salida = ''
  return {
    name: 'fuentes',
    config: () => ({ define: { __BASE_FUENTES__: JSON.stringify(base) } }),
    configResolved(c) {
      modo = c.mode
      salida = c.command === 'build' ? join(c.root, c.build.outDir) : ''
    },
    resolveId: (id) => (id === VIRTUAL ? '\0' + VIRTUAL : undefined),
    load(id) {
      if (id !== '\0' + VIRTUAL) return
      if (modo !== 'autonomo') return 'export default null'
      const lista: string[] = JSON.parse(readFileSync(join(raiz, 'src/fuentes-recomendadas.json'), 'utf8'))
      const lock = JSON.parse(readFileSync(join(raiz, 'scripts/fuentes.lock.json'), 'utf8'))
      const datos: Record<string, string> = {}
      for (const nombre of lista.flatMap((f) => Object.keys(lock[f].a))) {
        const archivo = join(carpeta, nombre)
        if (!existsSync(archivo)) throw Error('Faltan fuentes. Ejecuta: npm run fuentes -- --recomendadas')
        datos[nombre] = 'data:font/woff2;base64,' + readFileSync(archivo).toString('base64')
      }
      return 'export default ' + JSON.stringify(datos)
    },
    configureServer(server) {
      server.middlewares.use('/fuentes/', (req, res) => {
        const nombre = (req.url || '').slice(1).split('?')[0]
        const valido = /^[a-z0-9-]+\.woff2$/.test(nombre) && existsSync(join(carpeta, nombre))
        // Sin esto, Vite respondería con la página del editor en vez de un error.
        res.statusCode = valido ? 200 : 404
        res.setHeader('Content-Type', 'font/woff2')
        res.end(valido ? readFileSync(join(carpeta, nombre)) : undefined)
      })
    },
    writeBundle() {
      if (modo === 'autonomo' || process.env.LB_SIN_FUENTES || !salida || !existsSync(carpeta)) return
      if (readdirSync(carpeta).length) cpSync(carpeta, join(salida, 'fuentes'), { recursive: true })
    },
  }
}
