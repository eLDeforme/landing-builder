/**
 * Los SVG se conservan como vectores: no pasan por el conversor a WebP. A cambio hay que
 * limpiarlos, porque un SVG puede incluir scripts, enlaces y recursos de otros sitios.
 * Se usa una lista de elementos permitidos: todo lo demás se elimina, incluidos los
 * metadatos que añaden Illustrator e Inkscape.
 */
const SVG = 'http://www.w3.org/2000/svg'
const XLINK = 'http://www.w3.org/1999/xlink'
const XML = 'http://www.w3.org/XML/1998/namespace'
const MAX_BYTES = 2 * 1024 * 1024
const prefix = 'data:image/svg+xml;base64,'
const allowed = new Set(
  (
    'svg g defs symbol use title desc path rect circle ellipse line polyline polygon text tspan textPath ' +
    'linearGradient radialGradient stop pattern clipPath mask marker image style switch a filter ' +
    'animate animateTransform animateMotion mpath set'
  ).split(' '),
)
// Píxeles por unidad, para los archivos que declaran su tamaño en milímetros o puntos.
const units: Record<string, number> = {
  '': 1,
  px: 1,
  pt: 96 / 72,
  pc: 16,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  in: 96,
}

export const isSvg = (src: string) => src.startsWith(prefix)

/** Solo se admiten referencias internas (#id) y fotos incrustadas en el propio archivo. */
const safeLink = (value: string) => /^\s*(#|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(value)
const externalUrl = /url\(\s*(?!['"]?\s*#)[^)]*\)/gi

function pixels(value: string | null) {
  const match = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value || '')
  return match ? Number(match[1]) * (units[match[2].toLowerCase()] || 0) : 0
}

export function cleanSvg(source: string): string {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
  const root = doc.documentElement
  if (root.namespaceURI !== SVG || root.localName !== 'svg' || doc.querySelector('parsererror'))
    throw Error('El SVG está dañado o no es válido. Vuelve a exportarlo desde tu programa de diseño.')

  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    const name = el.localName
    // Los filtros son una familia de elementos: feBlend, feGaussianBlur, etc.
    if (el.namespaceURI !== SVG || !(allowed.has(name) || /^fe[A-Z]/.test(name))) {
      el.remove()
      continue
    }
    // Una animación podría convertir un enlace interno en uno externo.
    if (/href/i.test(el.getAttribute('attributeName') || '')) {
      el.remove()
      continue
    }
    if (name === 'style')
      el.textContent = (el.textContent || '').replace(/@import[^;]*;?/gi, '').replace(externalUrl, 'none')
    for (const attr of Array.from(el.attributes)) {
      const foreign =
        attr.namespaceURI && ![XLINK, XML, 'http://www.w3.org/2000/xmlns/'].includes(attr.namespaceURI)
      const event = /^on/i.test(attr.localName)
      const link = ['href', 'src'].includes(attr.localName.toLowerCase()) && !safeLink(attr.value)
      if (foreign || event || link) el.removeAttributeNode(attr)
      else if (/url\(/i.test(attr.value)) attr.value = attr.value.replace(externalUrl, 'none')
    }
  }
  // Los comentarios suelen contener datos del programa que creó el archivo.
  const comments = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT)
  const found: Node[] = []
  while (comments.nextNode()) found.push(comments.currentNode)
  found.forEach((node) => node.parentNode?.removeChild(node))

  // Sin viewBox un SVG se recorta en lugar de escalarse, y sin medidas no se puede repetir.
  const box = (root.getAttribute('viewBox') || '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const boxed = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0
  const width = pixels(root.getAttribute('width')) || (boxed ? box[2] : 0)
  const height = pixels(root.getAttribute('height')) || (boxed ? box[3] : 0)
  if (!width || !height) throw Error('El SVG no indica su tamaño. Expórtalo con dimensiones o viewBox.')
  if (!boxed) root.setAttribute('viewBox', `0 0 ${width} ${height}`)
  root.setAttribute('width', String(width))
  root.setAttribute('height', String(height))
  return new XMLSerializer().serializeToString(root)
}

/** Texto a data URL. Se codifica por tramos para no superar el límite de argumentos. */
function encode(text: string) {
  const data = new TextEncoder().encode(text)
  let binary = ''
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192))
  return prefix + btoa(binary)
}

export async function readSvg(file: File) {
  if (file.size > MAX_BYTES) throw Error('El SVG supera los 2 MB. Simplifícalo o usa una foto.')
  return encode(cleanSvg(await file.text()))
}
