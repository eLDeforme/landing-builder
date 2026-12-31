import type { Project } from './model'

const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const attribute = (settings: object) => escape(JSON.stringify(settings))

export function marketingSettings({ seo }: Project) {
  const valid = (v: string, pattern: RegExp) => (pattern.test(v.trim()) ? v.trim() : '')
  return {
    ga: valid(seo.ga, /^G-[A-Z0-9]{4,32}$/),
    gtm: valid(seo.gtm, /^GTM-[A-Z0-9]{4,32}$/),
    pixel: valid(seo.pixel, /^\d{5,24}$/),
    ads: valid(seo.ads, /^AW-\d{5,24}(?:\/[A-Za-z0-9_-]{1,80})?$/),
  }
}

/** The exporter's CSP is local-only unless the owner has enabled specific providers. */
export function marketingCsp(p: Project) {
  const { ga, gtm, pixel, ads } = marketingSettings(p)
  const tag = 'https://www.googletagmanager.com'
  const main = 'https://www.google.com'
  const analytics = 'https://*.google-analytics.com'
  const adService = 'https://www.googleadservices.com'
  const script: string[] = []
  const img: string[] = []
  const connect: string[] = []
  const frame: string[] = []
  if (ga || gtm || ads) {
    script.push(tag)
    img.push(tag)
    connect.push(tag, main)
  }
  if (ga || gtm) {
    img.push(analytics)
    connect.push(analytics, 'https://*.google.com')
  }
  if (ads) {
    const endpoints = [
      adService,
      'https://googleads.g.doubleclick.net',
      'https://pagead2.googlesyndication.com',
      'https://www.google.cl',
    ]
    script.push(adService, main)
    img.push(...endpoints, main)
    connect.push(...endpoints, 'https://ad.doubleclick.net')
    frame.push(tag)
  }
  if (pixel) {
    script.push('https://connect.facebook.net')
    connect.push('https://www.facebook.com', 'https://connect.facebook.net')
    img.push('https://www.facebook.com')
  }
  return { script, connect, img, frame }
}

// Inline line art avoids an external request to a messaging provider on page load.
const chatIcon = `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.1">
  <path d="M5.4 22.1A12.3 12.3 0 1 1 10 26.7L3.6 28.4Z"/>
  <path fill="currentColor" stroke="none" d="M11.7 9.2c.6 0 .9.1 1.1.6l1.4 3.3c.2.4 0 .8-.3 1.1l-1 1.1c-.1.2-.1.5.1.8 1.1 1.9 2.6 3.1 4.5 3.9.3.2.6.1.8-.1l1.4-1.8c.2-.3.5-.3.9-.2l3.1 1.5c.3.1.5.3.5.7 0 2.5-2.2 3.5-3.9 3.4-3.9-.1-9.1-4.5-10.8-8.2-1.2-2.6-.2-4.7.9-5.7.3-.3.7-.4 1.3-.4Z"/>
</svg>`

function whatsappPanel(p: Project, asset: (url: string) => string) {
  const { wa, company, seo, form } = p
  const afterSubmit = form.action === 'whatsapp' && p.sections.some((s) => s.kind === 'form' && s.visible)
  if (!wa.enabled && !afterSubmit) return ''
  const { number, message, mode, open, close, days, zone, schedule, afterHours, delay } = wa
  const data = { number, message, company: company.name, page: seo.title || company.name, utm: seo.utm }
  if (!wa.enabled) return `<div hidden data-lb-wa="${attribute(data)}"></div>`

  const team = mode === 'team'
  const choices =
    team || mode === 'menu'
      ? wa.options
          .map((o) => {
            const src = team && o.image ? asset(o.image) : ''
            const picture = src
              ? `<img alt="" width="40" height="40" src="${escape(src)}" loading="lazy">`
              : ''
            const role = team && o.role ? `<small>${escape(o.role)}</small>` : ''
            const contact = attribute({ label: o.label, number: o.number, message: o.message })
            return `<button class="lb-choice" type="button" data-contact-choice="${contact}">${picture}
      <span>${escape(o.label || 'Chatear por WhatsApp')}${role}</span><span aria-hidden="true">↗</span></button>`
          })
          .join('')
      : ''
  const settings = attribute({ ...data, mode, open, close, days, zone, schedule, afterHours, delay })
  return `<aside aria-label="WhatsApp" class="lb-wa lb-${wa.side} lb-${wa.device}" hidden
    data-lb-wa="${settings}" style="--lb-size:${Number(wa.size)}px">
    <button type="button" class="lb-launch${wa.pulse ? ' lb-pulse' : ''}" aria-label="Abrir WhatsApp">
      ${wa.label ? `<span>${escape(wa.label)}</span>` : ''}${chatIcon}
    </button>
    <div class="lb-card" role="group" id="lb-choices" aria-label="Contacto por WhatsApp" hidden>
      <div class="lb-heading">
        ${chatIcon}<strong>${escape(company.name || 'WhatsApp')}</strong>
        <button type="button" aria-label="Cerrar panel de WhatsApp" class="lb-close">×</button>
      </div>
      <div class="lb-body">
        <div class="lb-greeting">${escape(wa.greeting)}</div>
        <div class="lb-closed" hidden>${escape(wa.closed)}</div>
        <div class="lb-options">${choices || '<button class="lb-choice" type="button" data-contact-choice="{}">Continuar por WhatsApp <span aria-hidden="true">↗</span></button>'}</div>
        <button type="button" class="lb-form-link" hidden>Ir al formulario <span aria-hidden="true">→</span></button>
        <div class="lb-status" role="status" hidden></div>
      </div>
    </div>
  </aside>`
}

function consentPanel(p: Project) {
  const tags = marketingSettings(p)
  const providers = [
    tags.ga && 'Google Analytics',
    tags.gtm && 'Google Tag Manager',
    tags.pixel && 'Meta Pixel',
    tags.ads && 'Google Ads',
  ].filter(Boolean)
  if (!providers.length) return ''
  return `<div class="lb-privacy" data-lb-tags="${attribute(tags)}">
    <button type="button" class="lb-settings" aria-controls="lb-consent">Preferencias de cookies</button>
    <div id="lb-consent" class="lb-consent" role="region" aria-label="Preferencias de cookies" hidden>
      <div><strong>Tu privacidad</strong>
      <div>Con tu permiso, usamos ${providers.join(', ')} para medir visitas y campañas mediante cookies. Puedes cambiar tu elección al pie de la página.</div></div>
      <div class="lb-actions"><button type="button" data-consent="no">Rechazar</button>
      <button type="button" data-consent="yes">Aceptar</button></div>
    </div>
  </div>`
}

export function widgetsHTML(p: Project, asset: (url: string) => string = (url) => url) {
  return whatsappPanel(p, asset) + consentPanel(p)
}
