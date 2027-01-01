import { strToU8, zip, type Zippable } from 'fflate'
import { choiceTypes, contrast, projectSchema, secureUrl, type Project } from './model'
import { bodyHTML, escape as e, fontCss, projectFonts, resolvePhoto, siteCss } from './site'
import { licencia } from './fuentes'
import runtime from './runtime-site.js?raw'
import widgets from './runtime-widgets.js?raw'
import privateRules from '../runtime/private/.htaccess?raw'
import { cleanSvg, isSvg } from './svg'
import { marketingCsp, marketingSettings } from './widgets'

const php = import.meta.glob('../runtime/**/*', { eager: true, query: '?raw', import: 'default' }) as Record<
  string,
  string
>
export function check(p: Project) {
  const errors: string[] = [],
    warnings: string[] = []
  const visible = p.sections.filter((s) => s.visible)
  const form = visible.find((s) => s.kind === 'form')
  if (!visible.length) errors.push('Activa al menos una sección.')
  if (!p.company.name.trim()) errors.push('Escribe el nombre del negocio.')
  if (!form && p.wa.enabled && (p.wa.mode === 'lead' || (p.wa.schedule && p.wa.afterHours === 'form')))
    errors.push('Activa el formulario para captar contactos por WhatsApp.')
  if (form) {
    if (!p.fields.some((f) => !['hidden', 'checkbox'].includes(f.type)))
      errors.push('Agrega un campo de contacto al formulario.')
    if (!p.fields.some((f) => ['email', 'tel'].includes(f.type) && f.required && !f.condition))
      warnings.push('El formulario admite consultas sin correo ni teléfono.')
    if (!p.company.privacy.trim()) warnings.push('Agrega un aviso de privacidad en Negocio.')
    for (const f of p.fields) {
      if (!f.label.trim()) errors.push('Revisa los campos sin etiqueta.')
      if (
        choiceTypes.includes(f.type) &&
        (!f.options.length || f.options.some((o) => !o.trim() || o.length > f.maxLength))
      )
        errors.push('Revisa las opciones de «' + f.label + '».')
      if (
        f.type === 'hidden' &&
        (f.placeholder.length > f.maxLength || (f.required && !f.placeholder.trim()))
      )
        errors.push('Revisa el valor oculto de «' + f.label + '».')
      if (f.condition && !p.fields.some((x) => x.id === f.condition?.fieldId && !x.condition))
        errors.push('Revisa la condición de «' + f.label + '».')
    }
    if (p.form.action === 'download' && !p.form.pdf) errors.push('Selecciona un PDF en Formulario.')
    if (p.form.action === 'redirect' && !secureUrl(p.form.url))
      errors.push('La redirección necesita una dirección HTTPS.')
  }
  const number = (s: string) => /^[1-9]\d{6,14}$/.test(s.replace(/[+ ()-]/g, ''))
  if (((form && p.form.action === 'whatsapp') || p.wa.enabled) && !number(p.wa.number))
    errors.push('Completa el número de WhatsApp con código de país.')
  if (
    p.wa.enabled &&
    ['team', 'menu'].includes(p.wa.mode) &&
    (!p.wa.options.length || p.wa.options.some((o) => !o.label.trim() || (o.number && !number(o.number))))
  )
    errors.push('Revisa las opciones y los números de WhatsApp.')
  if (p.wa.enabled && p.wa.schedule && (!p.wa.days.length || !p.wa.open || !p.wa.close))
    errors.push('Completa los días y horarios de atención.')
  if (!p.seo.description.trim())
    warnings.push(
      visible.some((s) => s.kind === 'hero' && s.text.trim())
        ? 'Se usará el texto de portada como descripción SEO.'
        : 'Se usará el nombre del negocio como descripción SEO.',
    )
  if (!p.company.address.trim() && visible.some((s) => s.kind === 'map'))
    warnings.push('Completa la dirección en Negocio para mostrar el enlace al mapa.')
  if (p.seo.url && !secureUrl(p.seo.url)) errors.push('La URL del sitio debe empezar por https://.')
  if (!p.seo.url) warnings.push('Sin URL pública se omite el mapa del sitio.')
  if (contrast(p.design.background, p.design.text) < 4.5)
    warnings.push('Hay poco contraste entre el fondo y el texto.')
  for (const f of projectFonts(p))
    if (!f.disponible)
      warnings.push('La fuente ' + f.nombre + ' no está en esta versión del editor. Se usará una parecida.')
  for (const s of visible) {
    const { background, text } = s.style
    if (
      text &&
      contrast(text, background || (s.bg === 'brand' ? p.design.primary : p.design.background)) < 4.5
    )
      warnings.push('Hay poco contraste en «' + s.name + '».')
  }
  if (!form) warnings.push('La página está sin formulario. Se omitirá el componente SMTP.')
  const marketing = marketingSettings(p)
  const providers = {
    ga: 'Google Analytics',
    gtm: 'Google Tag Manager',
    pixel: 'Meta Pixel',
    ads: 'Google Ads',
  }
  for (const k of ['ga', 'gtm', 'pixel', 'ads'] as const) {
    if (p.seo[k].trim() && !marketing[k]) errors.push('Comprueba el identificador de ' + providers[k] + '.')
  }
  if (p.wa.enabled && p.wa.schedule) {
    try {
      new Intl.DateTimeFormat('es', { timeZone: p.wa.zone })
    } catch {
      errors.push('Comprueba la zona horaria de WhatsApp.')
    }
  }
  if (
    form &&
    p.wa.enabled &&
    p.form.action === 'redirect' &&
    (p.wa.mode === 'lead' || (p.wa.schedule && p.wa.afterHours === 'form'))
  ) {
    warnings.push('La redirección automática sustituye la opción de continuar al chat.')
  }
  for (const s of visible) {
    if (
      s.button &&
      s.kind !== 'form' &&
      !visible.some((x) => x.id === s.link || x.kind === s.link) &&
      !secureUrl(s.link)
    ) {
      warnings.push('El botón de «' + s.name + '» no tiene un destino activo y se ocultará.')
    }
  }
  if (!visible.some((s) => s.kind === 'hero' && s.title.trim()))
    warnings.push('Falta el título principal de la página.')
  return { errors: [...new Set(errors)], warnings, form: !!form }
}

function headers(p: Project) {
  const allow = marketingCsp(p)
  return `DirectoryIndex index.html
AddType image/svg+xml .svg
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "DENY"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
  Header always set Content-Security-Policy "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' ${allow.script.join(' ')}; img-src 'self' data: ${allow.img.join(' ')}; connect-src 'self' ${allow.connect.join(' ')}; frame-src 'self' ${allow.frame.join(' ')}"
  <FilesMatch "\\.(js|css|webp|jpg|png|svg|woff2)$">
    Header set Cache-Control "public, max-age=86400"
  </FilesMatch>
  # Un SVG abierto directamente se muestra aislado, sin ejecutar código.
  <FilesMatch "\\.svg$">
    Header always set Content-Security-Policy "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"
  </FilesMatch>
</IfModule>
<IfModule LiteSpeed>
  RewriteEngine On
  RewriteRule ^api/ - [E=Cache-Control:no-cache]
</IfModule>
`
}
function instructions(update: boolean, form: boolean) {
  return `PUBLICACIÓN EN ENHANCE · LITESPEED

Confirma la carpeta pública asignada al dominio en Enhance y activa HTTPS.
Haz una copia de seguridad de los archivos existentes. Fusiona las reglas de
.htaccess si ya tienes personalizaciones. Descomprime el ZIP en la carpeta
del sitio que CONTIENE la raíz pública, nunca entero dentro de public_html.
Copia el contenido de public_html en la raíz asignada al dominio.

${
  form
    ? `Usa PHP 8.3+ con OpenSSL, mbstring, filter, ctype y sesiones. landing_private
debe quedar junto a la raíz pública, sin exposición web por ningún dominio.
PHP necesita lectura y escritura ahí. Protege el acceso al panel y a las copias.
${
  update
    ? `Actualización para un sitio instalado. Combina los directorios sin borrar
landing_private/config.json. El paquete no contiene claves ni reinstala SMTP.`
    : `Visita https://TU-DOMINIO/api/instalar.php y escribe la clave mostrada en
el editor, los datos del buzón SMTP y el destinatario. Usa 587 STARTTLS o
465 TLS según tu proveedor. Al aceptar el servidor el mensaje de prueba
se guarda la cuenta y se bloquea el instalador. Verifica la recepción.`
}
Comprueba un envío desde la página. La app no conserva consultas. Si el
servidor de correo falla, el visitante deberá volver a intentar el envío.
Los archivos limits-*.json contienen solo contadores temporales y marcas
horarias. Elimina recursos PDF antiguos si ya no se ofrecen.`
    : `Sitio estático sin formulario. Si antes tenías formularios en este dominio,
retira la API anterior al desactivarlos y protege las copias de las claves.`
}

Borra del servidor el ZIP y estas instrucciones después de copiar los archivos.
Purga la caché de LiteSpeed tras cada actualización. Excluye /api/ de otras
cachés y CDN. Comprueba los enlaces y la visualización móvil.
`
}
function asBytes(data: string) {
  return Uint8Array.from(atob(data.split(',')[1]), (x) => x.charCodeAt(0))
}
export class SessionError extends Error {}
async function bytes(url: string) {
  if (url.startsWith('data:')) return asBytes(url)
  const r = await fetch(url)
  if (r.status === 401)
    throw new SessionError('Tu sesión venció. Entra de nuevo en otra pestaña y vuelve a exportar.')
  if (!r.ok) throw Error('No se pudo cargar un recurso local.')
  return new Uint8Array(await r.arrayBuffer())
}
/** Copia reducida para celulares. Devuelve undefined si no ahorra al menos un 20 %. */
async function mobileCopy(data: Uint8Array<ArrayBuffer>) {
  const img = await createImageBitmap(new Blob([data]))
  const scale = 900 / Math.max(img.width, img.height)
  if (scale >= 1) return img.close()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  const small = asBytes(canvas.toDataURL('image/webp', 0.76))
  return small.length < data.length * 0.8 ? small : undefined
}
const hex = (values: Uint8Array) => Array.from(values, (x) => x.toString(16).padStart(2, '0')).join('')
export async function exportSite(input: Project, update = false) {
  const p = projectSchema.parse(input)
  const { errors, form } = check(p)
  if (errors.length) throw Error(errors[0])
  const files: Zippable = {}
  function put(path: string, data: string) {
    files[path] = strToU8(data)
  }
  const photos = new Map<string, string>()
  function asset(src: string) {
    if (!src) return ''
    if (!photos.has(src)) {
      const ext = src.startsWith('data:image/png')
        ? 'png'
        : src.startsWith('data:image/jpeg')
          ? 'jpg'
          : isSvg(src)
            ? 'svg'
            : 'webp'
      photos.set(src, 'assets/foto-' + (photos.size + 1) + '.' + ext)
    }
    return photos.get(src)!
  }
  let page = bodyHTML(p, asset)
  // Solo las fotos del contenido: el navegador elige la versión según el ancho de la pantalla.
  for (const [src, path] of photos) {
    if (
      isSvg(src) ||
      (!page.includes(`class="photo" loading="lazy" src="${path}"`) &&
        !page.includes(`class="photo" loading="eager" src="${path}"`))
    )
      continue
    const small = await mobileCopy(await bytes(resolvePhoto(src)))
    if (!small) continue
    const mobile = path.replace(/\.\w+$/, '-m.webp')
    files['public_html/' + mobile] = [small, { level: 0 }]
    page = page.replace(
      new RegExp(`<img class="photo" loading="\\w+" src="${path}"[^>]*>`, 'g'),
      (img) => `<picture><source media="(max-width:760px)" srcset="${mobile}">${img}</picture>`,
    )
  }
  const hero = p.sections.find((x) => x.kind === 'hero' && x.visible)
  const desc = p.seo.description.trim() || hero?.text.trim() || p.company.name
  const base = secureUrl(p.seo.url)
  const tag = crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
  const title = p.seo.title || p.company.name
  // Las redes sociales no muestran SVG en las tarjetas al compartir.
  const share = [p.seo.share, hero?.image].find((src) => src && !isSvg(src))
  const image = share && base ? new URL(asset(share), base.endsWith('/') ? base : base + '/').href : ''
  put(
    'public_html/index.html',
    `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="description" content="${e(desc)}">
<meta property="og:title" content="${e(title)}"><meta property="og:type" content="website">
<meta property="og:description" content="${e(desc)}">
${image ? `<meta property="og:image" content="${e(image)}">` : ''}
${base ? `<link rel="canonical" href="${e(base)}">` : ''}
${p.seo.favicon || p.company.logo ? `<link rel="icon" href="${asset(p.seo.favicon || p.company.logo)}">` : ''}
<link rel="stylesheet" href="assets/site.css?v=${tag}">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', name: p.company.name, url: base || undefined, telephone: p.company.phone || undefined }).replaceAll('<', '\\u003c')}</script>
<script type="module" src="assets/site.js?v=${tag}"></script>
</head><body>${page.replace(/(assets\/foto-\d+(?:-m)?\.(?:webp|png|jpg|svg))(?=[")])/g, '$1?v=' + tag)}</body></html>`,
  )
  put('public_html/assets/site.css', fontCss(p, false) + '\n' + siteCss)
  put(
    'public_html/assets/site.js',
    runtime.replace("'./runtime-widgets.js'", "'./runtime-widgets.js?v=" + tag + "'") +
      '\nsetupSite(document, false);',
  )
  put('public_html/assets/runtime-widgets.js', widgets)
  put('public_html/.htaccess', headers(p))
  put(
    'public_html/robots.txt',
    'User-agent: *\nDisallow: /api/\n' +
      (base ? 'Sitemap: ' + new URL('sitemap.xml', base.endsWith('/') ? base : base + '/').href : ''),
  )
  if (base)
    put(
      'public_html/sitemap.xml',
      '<?xml version="1.0" encoding="utf-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
        e(base) +
        '</loc></url></urlset>',
    )
  for (const [src, path] of photos) {
    const data = await bytes(resolvePhoto(src))
    // Un .landing importado pudo editarse a mano: el SVG se limpia otra vez al publicar.
    if (isSvg(src)) put('public_html/' + path, cleanSvg(new TextDecoder().decode(data)))
    else files['public_html/' + path] = [data, { level: 0 }]
  }
  // La licencia OFL debe acompañar a cada fuente que se distribuye.
  for (const f of projectFonts(p).filter((x) => x.caras.length)) {
    for (const c of f.caras) files['public_html/assets/' + c.archivo] = [await bytes(c.url), { level: 0 }]
    put(`public_html/assets/LICENSE-${f.familia}.txt`, await licencia(f))
  }
  let key = ''
  if (form) {
    put('landing_private/.htaccess', privateRules)
    for (const [name, contents] of Object.entries(php)) {
      if (update && /\/instalar\.(php|css)$/.test(name)) continue
      const dest = name
        .replace('../runtime/private/', 'landing_private/')
        .replace('../runtime/public/', 'public_html/')
      if (!/^(landing_private|public_html)\//.test(dest) || !/(\.php|\.css|\/LICENSE)$/.test(dest)) continue
      put(dest, contents)
    }
    if (!files['public_html/api/contacto.php'] || !files['landing_private/PHPMailer/src/SMTP.php'])
      throw Error('Faltan los componentes PHP.')
    if (!update) {
      key = hex(crypto.getRandomValues(new Uint8Array(20)))
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
      put('landing_private/installation.json', JSON.stringify({ keyHash: hex(new Uint8Array(hash)) }))
    }
    put(
      'landing_private/form.json',
      JSON.stringify({
        business: p.company.name,
        fields: p.fields,
        subject: p.form.subject,
        download: p.form.action === 'download',
      }),
    )
    if (p.form.action === 'download')
      files['landing_private/recurso.pdf'] = [asBytes(p.form.pdf), { level: 0 }]
  }
  put('INSTALACION.txt', instructions(update, form))
  const zipFile = await new Promise<Blob>((resolve, reject) =>
    zip(files, { level: 5 }, (err, out) =>
      err ? reject(err) : resolve(new Blob([Uint8Array.from(out)], { type: 'application/zip' })),
    ),
  )
  return { zipFile, key }
}
