import { foreground, secureUrl, type Field, type Project, type Section } from './model'
import { widgetsHTML } from './widgets'
import mainCss from './site.css?raw'
import widgetCss from './widgets.css?raw'
import { fuente, reglas, usadas } from './fuentes'

export const photos = import.meta.glob('./assets/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
export const resolvePhoto = (url: string) =>
  url.startsWith('@') ? photos['./assets/' + url.slice(1) + '.webp'] || '' : url
export const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", '&#39;')
const e = escape
const mountain =
  '<svg viewBox="0 0 48 32" width="44" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round" aria-hidden="true"><path d="M2 28 19 4l6 9 5-7 16 22H2ZM15 28 25 13l10 15M12 14l4 1 3-4 4 5m5-6 2 5 3-1"/></svg>'
const arrow =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h18m-7-7 7 7-7 7"/></svg>'
const pin =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>'

export const siteCss = `${mainCss}\n${widgetCss}`
/** Solo las fuentes que usa el proyecto. En la vista previa salen del editor; al publicar, de assets/. */
export const fontCss = (p: Project, preview: boolean) =>
  reglas(projectFonts(p), (c) => (preview ? c.url : './' + c.archivo))

function fieldHTML(f: Field) {
  const label = e(f.label) + (f.required ? ' *' : '')
  const attr = `name="${f.id}" ${f.required ? 'required' : ''}`
  const limits = `placeholder="${e(f.placeholder)}" maxlength="${f.maxLength}"`
  let content = ''
  switch (f.type) {
    case 'hidden':
      return `<input type="hidden" ${attr} value="${e(f.placeholder)}">`
    case 'textarea':
      content = `<textarea rows="4" ${attr} ${limits}></textarea>`
      break
    case 'checkbox':
      content = `<label class="check"><input type="checkbox" ${attr}>${label}</label>`
      break
    case 'radio':
      content =
        `<fieldset><legend>${label}</legend>` +
        f.options
          .map((o) => `<label class="check"><input type="radio" ${attr} value="${e(o)}">${e(o)}</label>`)
          .join('') +
        '</fieldset>'
      break
    case 'select':
    case 'multiselect':
      content =
        `<select ${attr} ${f.type === 'multiselect' ? 'multiple' : ''}>` +
        (f.type === 'select'
          ? `<option value="">${e(f.placeholder) || 'Selecciona una opción'}</option>`
          : '') +
        f.options.map((o) => `<option value="${e(o)}">${e(o)}</option>`).join('') +
        '</select>'
      break
    default:
      content = `<input type="${f.type}" ${attr} ${limits} ${f.type === 'number' ? 'step="any"' : ''}>`
  }
  return `<div class="field ${f.half ? 'half' : ''}" ${f.condition ? `data-parent="${f.condition.fieldId}" data-value="${e(f.condition.value)}"` : ''}>${['checkbox', 'radio'].includes(f.type) ? content : `<label>${label}${content}</label>`}</div>`
}

function contact(p: Project, s: Section) {
  const f = p.form
  const destination = f.action === 'redirect' ? ` data-url="${e(secureUrl(f.url))}"` : ''
  return `<div class="contact"><form data-contact data-action="${f.action}" data-utm="${p.seo.utm}"${destination} data-wa="${p.wa.enabled && p.wa.mode === 'lead'}" method="post" action="api/contacto.php">
    ${p.fields.map(fieldHTML).join('')}
    <label class="trap" aria-hidden="true">Dejar vacío<input name="website" autocomplete="off" tabindex="-1"></label>
    ${p.company.privacy ? `<small>${e(p.company.privacy)}</small>` : ''}
    <button class="action" type="submit">${e(s.button) || 'Enviar'}${arrow}</button>
    <span role="alert"></span>
    </form>
    <div class="result" tabindex="-1" hidden><p>${e(f.thanks) || 'Gracias por escribirnos.'}</p></div></div>`
}

/** Fuentes del diseño global y de las secciones visibles que usan otra. */
export const projectFonts = (p: Project) =>
  usadas(
    p.design.heading,
    p.design.body,
    ...p.sections.filter((s) => s.visible).flatMap((s) => [s.style.heading, s.style.body]),
  )
type Type = Pick<
  Project['design'],
  | 'heading'
  | 'body'
  | 'titleScale'
  | 'textScale'
  | 'titleTracking'
  | 'titleLeading'
  | 'textTracking'
  | 'textLeading'
  | 'titleWeight'
>
/** Variables CSS de la tipografía. Sirve para el diseño global y para lo que cambie una sección. */
function typeVars(t: Partial<Type>) {
  const vars: string[] = []
  const add = (name: string, value: string | number | undefined) => {
    if (value !== undefined) vars.push(`--${name}:${value}`)
  }
  add('heading', t.heading && fuente(t.heading).css)
  add('body', t.body && fuente(t.body).css)
  add('scale', t.titleScale && t.titleScale / 100)
  add('text-scale', t.textScale && t.textScale / 100)
  add('title-tracking', t.titleTracking !== undefined ? t.titleTracking / 100 + 'em' : undefined)
  add('title-leading', t.titleLeading)
  add('text-tracking', t.textTracking !== undefined ? t.textTracking / 100 + 'em' : undefined)
  add('text-leading', t.textLeading)
  // «auto» deja el grosor de la plantilla; en una sección, vuelve a él aunque el global sea otro.
  add('title-weight', t.titleWeight === 'auto' ? 'initial' : t.titleWeight)
  return vars.join(';')
}
/** Colores propios de una sección. Si solo cambia el fondo, el texto se ajusta para que se lea. */
function sectionColors({ background, text, title, button }: Section['style']) {
  const color = text || (background && foreground(background))
  return [
    background && `background:${background}`,
    color && `color:${color}`,
    title && `--title-color:${title}`,
    button && `--button:${button};--on-button:${foreground(button)}`,
  ]
    .filter(Boolean)
    .join(';')
}

export function bodyHTML(p: Project, asset: (src: string) => string = resolvePhoto) {
  const { company: c, design: d } = p
  const visible = p.sections.filter((s) => s.visible)
  const headerOver =
    visible[0]?.kind === 'header' &&
    visible[1]?.kind === 'hero' &&
    ['impact', 'conversion'].includes(p.template)
  const brand = `<div class="brand">${c.logo ? `<img src="${e(asset(c.logo))}" alt="${e(c.name)}">` : (c.symbol ? mountain : '') + e(c.name)}</div>`
  const vars = `--primary:${d.primary};--on-primary:${foreground(d.primary)};--bg:${d.background};--ink:${d.text};--accent:${d.accent};--on-accent:${foreground(d.accent)};--radius:${d.radius}px;${typeVars(d)};--width:${d.width}px;--space:${d.space / 100};--veil:${d.overlay / 100}`
  function block(s: Section) {
    const target = visible.find((x) => x.id === s.link || x.kind === s.link)
    const dest = secureUrl(s.link) || (target ? '#' + target.id : '')
    const action = s.button && dest ? `<a class="action" href="${e(dest)}">${e(s.button)}${arrow}</a>` : ''
    // Imagen de fondo: decorativa, detrás del contenido. Las rutas y data URL no llevan
    // espacios ni paréntesis, por lo que url() puede ir sin comillas dentro del atributo.
    const backdrop =
      s.bgImage && s.kind !== 'header'
        ? `<div class="backdrop ${s.bgMode}" aria-hidden="true" style="background-image:url(${e(asset(s.bgImage))});opacity:${s.bgOpacity / 100};--tile:${s.bgSize}px"></div>`
        : ''
    const attrs = `id="${s.id}" data-section="${s.id}" class="block ${s.kind} ${s.bg} ${s.align}${backdrop ? ' has-backdrop' : ''}" style="${[`--pad:${s.spacing}px`, typeVars(s.style), sectionColors(s.style)].filter(Boolean).join(';')}"`
    const image = (loading = 'lazy') =>
      s.image ? `<img class="photo" loading="${loading}" src="${e(asset(s.image))}" alt="${e(s.alt)}">` : ''
    const kicker = s.kicker ? `<div class="kicker">${s.kind === 'hero' ? pin : ''}${e(s.kicker)}</div>` : ''
    const title = s.title ? `<h2>${e(s.title)}</h2>` : ''
    const text = s.text ? `<p>${e(s.text)}</p>` : ''
    const intro = kicker + title + text
    const links = visible
      .filter((x) => x.inNav && x.id !== s.id)
      .map((x) => `<a href="#${x.id}">${e(x.name)}</a>`)
      .join('')
    if (s.kind === 'header')
      return `<header ${attrs}><div class="inner">${brand}<nav>${links}</nav>${action}${links ? '<button class="hamb" aria-label="Mostrar navegación" aria-expanded="false">☰</button>' : ''}</div></header>`
    if (s.kind === 'hero') {
      return `<section ${attrs}>${backdrop}${image('eager')}<div class="inner"><div class="copy">${kicker}<h1>${e(s.title)}</h1>${text}${action}</div></div></section>`
    }
    if (s.kind === 'footer') {
      const info = [c.email, c.phone, c.address, c.hours, c.credit]
        .filter(Boolean)
        .map((x) => `<span>${e(x)}</span>`)
        .join('')
      return `<footer ${attrs}>${backdrop}<div class="inner">${brand}<div>${info}${['instagram', 'facebook']
        .map((k) => {
          const url = secureUrl(c[k as 'instagram' | 'facebook'])
          return url
            ? `<a href="${e(url)}" rel="noreferrer">${k === 'instagram' ? 'Instagram' : 'Facebook'}</a>`
            : ''
        })
        .join('')}</div></div></footer>`
    }
    let inside = intro
    if (s.kind === 'form') inside = `<div>${intro}</div>` + contact(p, s)
    else if (s.kind === 'about') inside = `<div>${intro}${action}</div>` + image()
    else if (s.kind === 'map') {
      inside += `<p>${e([c.address, c.hours].filter(Boolean).join(' · '))}</p>`
      if (c.address.trim())
        inside += `<a class="action" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(c.address)}" rel="noreferrer">Ver ubicación ${arrow}</a>`
    } else if (s.kind === 'faq')
      inside += s.items
        .map((i) => `<details><summary>${e(i.title)}</summary><p>${e(i.text)}</p></details>`)
        .join('')
    else if (s.kind === 'cta') inside += action
    else
      inside +=
        `<div class="cards-grid">` +
        s.items
          .map(
            (i) =>
              `<article>${i.image ? `<img class="photo" loading="lazy" src="${e(asset(i.image))}" alt="${e(i.alt || i.title)}">` : ''}<h3>${e(i.title)}</h3>${i.text ? `<p>${e(i.text)}</p>` : ''}</article>`,
          )
          .join('') +
        '</div>' +
        action
    return `<section ${attrs}>${backdrop}<div class="inner">${inside}</div></section>`
  }
  return `<div id="site" class="${p.template} ${headerOver ? 'over' : ''} ${d.shadow ? 'shadows' : ''} ${d.animated ? 'animate' : ''} button-${d.buttonShape} button-${d.buttonStyle} ${d.titleCase === 'uppercase' ? 'title-upper' : ''} ${d.buttonCase === 'uppercase' ? 'button-upper' : ''}" style="${vars}">${visible.map(block).join('')}${widgetsHTML(p, asset)}</div>`
}
