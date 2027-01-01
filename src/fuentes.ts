// Catálogo de fuentes. Un proyecto guarda «serif», «sans», «classic», «mono» o «f:» seguido del identificador.
import sans from '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url'
import serif from '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url'
import locales from 'virtual:fuentes-locales'
import catalogo from './fuentes.json'
import filtros from './fuentes-filtros.json'
import lista from './fuentes-recomendadas.json'

export type Cara = { archivo: string; url: string; peso: string }
export type Fuente = {
  valor: string
  nombre: string
  tipo: string
  familia: string
  /** Valor listo para font-family, con alternativas del sistema. */
  css: string
  caras: Cara[]
  negrita: boolean
  disponible: boolean
  /** Lugar entre las más usadas en Google Fonts; 1 es la primera. */
  lugar: number
  /** Códigos de `estilos`. */
  estilo: string
}
export const tipos: Record<string, string> = {
  'sans-serif': 'Sin serifa',
  serif: 'Con serifa',
  slab: 'Serifa gruesa',
  display: 'Títulos y decorativas',
  handwriting: 'Manuscritas',
  monospace: 'Monoespaciadas',
}
/** Provienen de las etiquetas de Google Fonts; se asignan en scripts/fuentes.mjs. */
export const estilos: Record<string, string> = {
  e: 'Elegante',
  p: 'Profesional',
  m: 'Moderna',
  a: 'Amigable',
  d: 'Divertida',
  c: 'Clásica',
  l: 'Llamativa',
  h: 'Hecha a mano',
  t: 'Tecnológica',
  r: 'De época',
}
const alternativa: Record<string, string> = {
  'sans-serif': 'Arial,sans-serif',
  serif: 'Georgia,serif',
  display: 'Arial,sans-serif',
  handwriting: 'cursive',
  monospace: 'monospace',
}
const propia = (
  valor: string,
  nombre: string,
  tipo: string,
  familia: string,
  css: string,
  caras: Cara[],
) => ({
  valor,
  nombre,
  tipo,
  familia,
  css,
  caras,
  negrita: true,
  disponible: true,
  lugar: 0,
  estilo: 'p',
})
const propias: Fuente[] = [
  propia('sans', 'DM Sans', 'sans-serif', 'DM', 'DM,Arial,sans-serif', [
    { archivo: 'sans.woff2', url: sans, peso: '100 1000' },
  ]),
  propia('serif', 'Source Serif 4', 'serif', 'Source', 'Source,Georgia,serif', [
    { archivo: 'serif.woff2', url: serif, peso: '200 900' },
  ]),
  propia('classic', 'Georgia', 'serif', 'Georgia', 'Georgia,serif', []),
  propia('mono', 'Monoespaciada', 'monospace', 'monospace', 'monospace', []),
]
// Absoluta: la vista previa es un marco sin dirección propia.
const direccion = (archivo: string) =>
  locales ? locales[archivo] : new URL(__BASE_FUENTES__ + archivo, document.baseURI).href

function externa([id, nombre, tipo, pesos]: string[]): Fuente {
  const variable = pesos.includes('-')
  const caras = variable
    ? [{ archivo: id + '.woff2', peso: pesos.replace('-', ' ') }]
    : pesos.split(',').map((peso) => ({ archivo: `${id}-${peso}.woff2`, peso }))
  const disponible = caras.every((c) => !locales || locales[c.archivo])
  const familia = 'F-' + id
  const [lugar, estilo] = (filtros as unknown as Record<string, [number, string]>)[id] || [9999, '']
  return {
    valor: 'f:' + id,
    nombre,
    // Google agrupa las de serifa gruesa con las demás; aquí tienen su propio filtro.
    tipo: estilo.includes('s') && tipo !== 'monospace' ? 'slab' : tipo,
    familia,
    lugar,
    estilo,
    css: (disponible ? familia + ',' : '') + alternativa[tipo],
    caras: disponible ? caras.map((c) => ({ ...c, url: direccion(c.archivo) })) : [],
    negrita: variable ? Number(pesos.split('-')[1]) >= 600 : caras.length > 1,
    disponible,
  }
}
const todas = new Map([...propias, ...(catalogo as string[][]).map(externa)].map((f) => [f.valor, f]))
// Los códigos de barras y símbolos no se ofrecen, pero un proyecto que ya los use se sigue viendo.
export const fuentes = [...todas.values()].filter((f) => f.disponible && !f.estilo.includes('x'))
export const recomendadas = [...propias, ...lista.map((id) => todas.get('f:' + id)!)].filter(
  (f) => f?.disponible,
)

/** Una fuente desconocida, de otra versión del editor, se reemplaza por la letra del sistema. */
export function fuente(valor: string): Fuente {
  return (
    todas.get(valor) || {
      ...propia(valor, valor.replace(/^f:/, ''), 'sans-serif', 'Arial', 'Arial,sans-serif', []),
      disponible: false,
    }
  )
}
/** Fuentes sin repetir: títulos y textos pueden usar la misma. */
export const usadas = (...valores: (string | undefined)[]) =>
  [...new Set(valores.filter((v): v is string => !!v))].map(fuente)

export const reglas = (lista: Fuente[], ruta: (c: Cara) => string) =>
  lista
    .flatMap((f) =>
      f.caras.map(
        (c) =>
          `@font-face{font-family:${f.familia};src:url("${ruta(c)}") format("woff2");font-weight:${c.peso};font-display:swap}`,
      ),
    )
    .join('\n')

const cargadas = new Map<string, Promise<unknown>>()
/** Carga una fuente en la página del editor. Falla en silencio: se ve la alternativa del sistema. */
export function cargar(f: Fuente) {
  return Promise.all(
    f.caras.map((c) => {
      if (!cargadas.has(c.archivo)) {
        const cara = new FontFace(f.familia, `url("${c.url}")`, { weight: c.peso })
        document.fonts.add(cara)
        cargadas.set(
          c.archivo,
          cara.load().catch(() => cargadas.delete(c.archivo)),
        )
      }
      return cargadas.get(c.archivo)
    }),
  )
}

/** Texto de la licencia OFL de una fuente, que debe acompañarla cuando se distribuye. */
export async function licencia(f: Fuente) {
  const [{ default: titulares }, { default: dm }, { default: source }] = await Promise.all([
    import('./fuentes-licencias.json'),
    import('../node_modules/@fontsource-variable/dm-sans/LICENSE?raw'),
    import('../node_modules/@fontsource-variable/source-serif-4/LICENSE?raw'),
  ])
  if (f.valor === 'sans') return dm
  if (f.valor === 'serif') return source
  const titular = (titulares as Record<string, string>)[f.valor.slice(2)]
  const inicio = dm.search(/This Font Software is licensed/i)
  if (!titular || inicio < 0) throw Error('Falta la licencia de ' + f.nombre)
  return titular + '\n\n' + dm.slice(inicio)
}
