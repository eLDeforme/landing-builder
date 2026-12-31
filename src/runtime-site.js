import { setupWidgets } from './runtime-widgets.js'

async function request(path, init) {
  const response = await fetch('api/' + path, { cache: 'no-store', ...init })
  const result = await response.json()
  if (!response.ok || result.ok !== true) throw Error(result.error || 'No se pudo completar el envío.')
  return result
}

export function setupSite(doc, preview) {
  const widgets = setupWidgets(doc, preview)
  const menu = doc.querySelector('.hamb')
  if (menu) {
    const nav = doc.querySelector('nav')
    const toggle = () => menu.setAttribute('aria-expanded', String(nav.classList.toggle('open')))
    menu.onclick = toggle
    nav.onclick = () => {
      if (nav.classList.contains('open')) toggle()
    }
  }
  const form = doc.querySelector('form[data-contact]')
  if (!form) return
  const status = form.querySelector('[role="alert"]')
  const button = form.querySelector('button[type=submit]')
  const result = form.nextElementSibling
  const settings = form.dataset
  function values() {
    const data = new FormData(form),
      fields = {}
    for (const input of form.elements) {
      if (!input.name || input.name === 'website' || input.disabled) continue
      if (input.type === 'checkbox') fields[input.name] = input.checked
      else if (input.multiple) fields[input.name] = data.getAll(input.name)
      else fields[input.name] = data.get(input.name) || ''
    }
    return fields
  }
  function update() {
    const fields = values()
    form.querySelectorAll('[data-parent]').forEach((row) => {
      const source = fields[row.dataset.parent]
      row.hidden = !(Array.isArray(source)
        ? source.includes(row.dataset.value)
        : String(source) === row.dataset.value)
      row.querySelectorAll('input,select,textarea').forEach((el) => (el.disabled = row.hidden))
    })
  }
  form.oninput = update
  update()
  function link(href, label, metric) {
    const el = doc.createElement('a')
    el.textContent = label
    el.className = 'action'
    el.href = href
    el.rel = 'noreferrer'
    el.onclick = (ev) => {
      if (preview) ev.preventDefault()
      else widgets.track(metric)
    }
    result.append(el)
  }
  form.onsubmit = async (ev) => {
    ev.preventDefault()
    if (button.disabled) return
    const fields = values()
    const website = form.elements.namedItem('website').value
    const utm = {}
    if (settings.utm === 'true' && !preview) {
      const params = new URLSearchParams(location.search)
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
        if (params.has(key)) utm[key] = params.get(key).slice(0, 200)
      }
    }
    button.disabled = true
    status.textContent = 'Enviando…'
    let response = {}
    try {
      if (!preview) {
        const { token } = await request('token.php')
        response = await request('contacto.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields, website, token, utm }),
        })
      }
    } catch (error) {
      status.textContent =
        error?.constructor === Error
          ? error.message
          : 'No se pudo confirmar el envío. Comprueba tu conexión e inténtalo de nuevo.'
      button.disabled = false
      return
    }
    form.hidden = true
    result.hidden = false
    result.focus()
    if (!preview) widgets.track('generate_lead')
    if (settings.action === 'download') link(response.download || '#', 'Descargar PDF', 'file_download')
    if (settings.action === 'whatsapp' || settings.wa === 'true' || settings.whatsapp === 'true')
      link(widgets.whatsapp(), 'Continuar por WhatsApp', 'whatsapp_click')
    if (settings.action === 'redirect' && settings.url) {
      if (!preview) location.assign(settings.url)
      else result.append('Destino: ' + settings.url)
    }
    if (preview) {
      const hint = doc.createElement('p')
      hint.textContent = 'Simulación. No se enviaron datos.'
      const again = doc.createElement('button')
      again.type = 'button'
      again.textContent = 'Probar de nuevo'
      again.className = 'action'
      again.onclick = () => {
        result.querySelectorAll('a,button,p:not(:first-child)').forEach((x) => x.remove())
        result.firstChild.nextSibling?.remove()
        result.hidden = true
        form.hidden = false
        status.textContent = ''
        button.disabled = false
      }
      result.append(hint, again)
    }
  }
}
