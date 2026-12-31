// This module is shipped verbatim with each site and also runs on the preview document.
function startTags(doc, tags) {
  const win = doc.defaultView
  const load = (url) => {
    const script = doc.createElement('script')
    script.async = true
    script.src = url
    doc.head.append(script)
  }
  const { ga, gtm, ads, pixel } = tags
  const adsId = ads.split('/')[0]
  if (ga || gtm || ads) {
    win.dataLayer ||= []
    win.gtag = function () {
      win.dataLayer.push(arguments)
    }
    if (gtm) {
      win.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
      load('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtm))
    }
    if (ga || adsId) {
      win.gtag('js', new Date())
      if (ga) win.gtag('config', ga)
      if (adsId) win.gtag('config', adsId)
      load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga || adsId))
    }
  }
  if (pixel) {
    if (!win.fbq) {
      function fbq() {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments)
        else fbq.queue.push(arguments)
      }
      Object.assign(fbq, { queue: [], loaded: true, version: '2.0', push: fbq })
      win.fbq = win._fbq = fbq
      load('https://connect.facebook.net/en_US/fbevents.js')
    }
    win.fbq('set', 'autoConfig', false, pixel)
    win.fbq('init', pixel)
    win.fbq('track', 'PageView')
  }
  return (event) => {
    if (!['generate_lead', 'whatsapp_click', 'file_download'].includes(event)) return
    // Only fixed event names. Never pass contact fields, download tokens or chat URLs.
    if (ga) win.gtag('event', event, { send_to: ga })
    else if (gtm) win.dataLayer.push({ event })
    if (ads.includes('/') && event === 'generate_lead') win.gtag('event', 'conversion', { send_to: ads })
    if (pixel) {
      if (event === 'generate_lead') win.fbq('track', 'Lead')
      else if (event === 'whatsapp_click') win.fbq('track', 'Contact')
      else win.fbq('trackCustom', 'FileDownload')
    }
  }
}

function consent(doc, preview) {
  const privacy = doc.querySelector('[data-lb-tags]')
  if (!privacy) return () => {}
  const tags = JSON.parse(privacy.dataset.lbTags)
  const panel = privacy.querySelector('.lb-consent')
  const settings = privacy.querySelector('.lb-settings')
  const win = doc.defaultView
  const key = 'lb-consent-v1:' + win.location.pathname + ':' + Object.values(tags).join(':')
  let choice
  let tracker
  if (!preview) {
    try {
      choice = win.localStorage.getItem(key)
    } catch {
      /* Cookies may be disabled. */
    }
  }
  if (choice === 'yes') tracker = startTags(doc, tags)
  panel.hidden = choice === 'yes' || choice === 'no'
  settings.addEventListener('click', () => {
    panel.hidden = false
    panel.querySelector('button').focus()
  })
  for (const button of panel.querySelectorAll('[data-consent]')) {
    button.addEventListener('click', () => {
      panel.hidden = true
      if (preview) return
      const next = button.dataset.consent
      try {
        win.localStorage.setItem(key, next)
      } catch {
        /* Honor choice on this page. */
      }
      if (next === 'yes') tracker ||= startTags(doc, tags)
      else if (tracker) {
        tracker = undefined
        win.location.reload() // Unload all external scripts when consent is withdrawn.
      }
    })
  }
  return (event) => {
    try {
      tracker?.(event)
    } catch {
      /* Marketing must never block a form or a link. */
    }
  }
}

function isOpen(settings) {
  if (!settings.schedule) return true
  const { zone, open, close, days } = settings
  try {
    const local = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      weekday: 'short',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date())
    const unit = (name) => local.find((x) => x.type === name).value
    const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(unit('weekday'))
    const time = unit('hour') + ':' + unit('minute')
    if (open === close) return days.includes(day)
    if (open < close) return days.includes(day) && time >= open && time < close
    // A shift that crosses midnight belongs to the day when it started.
    return (time >= open && days.includes(day)) || (time < close && days.includes((day + 6) % 7))
  } catch {
    return false
  }
}

export function setupWidgets(doc, preview) {
  const track = consent(doc, preview)
  const root = doc.querySelector('[data-lb-wa]')
  if (!root) return { track, whatsapp: () => '' }
  const wa = JSON.parse(root.dataset.lbWa)
  const win = doc.defaultView
  const campaign = !preview && wa.utm ? new URLSearchParams(win.location.search).get('utm_campaign') : ''
  function link(option = {}) {
    const phone = (option.number || wa.number).replace(/[+\s().-]/g, '')
    if (!/^[1-9]\d{6,14}$/.test(phone)) return ''
    const vars = {
      empresa: wa.company,
      servicio: option.label || wa.company,
      producto: option.label || wa.company,
      pagina: wa.page,
      campaña: (campaign || '').replace(/[^\p{L}\d _.-]/gu, '').slice(0, 80),
    }
    const message = (option.message || wa.message).replace(
      /\{(empresa|servicio|producto|pagina|campaña)\}/g,
      (_, name) => vars[name],
    )
    const url = new URL('https://wa.me/' + phone)
    if (message) url.searchParams.set('text', message)
    return url.href
  }
  const api = { track, whatsapp: () => link() }
  const launch = root.querySelector('.lb-launch')
  if (!launch) return api
  const card = root.querySelector('.lb-card')
  const status = root.querySelector('.lb-status')
  const closed = root.querySelector('.lb-closed')
  const options = root.querySelector('.lb-options')
  const formLink = root.querySelector('.lb-form-link')
  const form = doc.querySelector('form[data-contact]')
  const close = root.querySelector('.lb-close')
  function toggle(show) {
    card.hidden = !show
    launch.setAttribute('aria-expanded', String(show))
    if (show) close.focus({ preventScroll: true })
    else launch.focus({ preventScroll: true })
  }
  function contact(option) {
    const url = link(option)
    if (!url || preview) {
      toggle(true)
      status.hidden = false
      status.textContent = !url
        ? 'Falta configurar el número de WhatsApp.'
        : 'Vista previa · El chat se abrirá en la página publicada.'
      return
    }
    track('whatsapp_click')
    win.open(url, '_blank', 'noopener,noreferrer')
  }
  function focusForm() {
    if (!form) {
      toggle(true)
      status.hidden = false
      status.textContent = 'El formulario no está disponible.'
      return
    }
    toggle(false)
    form.dataset.whatsapp = 'true'
    form.scrollIntoView({ block: 'center' })
    const field = [...form.elements].find((el) => el.offsetWidth && el.tabIndex >= 0 && !el.disabled)
    field?.focus({ preventScroll: true })
  }
  function refresh() {
    const open = isOpen(wa)
    root.hidden = !open && wa.afterHours === 'hide'
    closed.hidden = open
    const toForm = wa.mode === 'lead' || (!open && wa.afterHours === 'form')
    options.hidden = toForm
    formLink.hidden = !toForm
    return open
  }
  launch.setAttribute('aria-controls', card.id)
  launch.setAttribute('aria-expanded', 'false')
  launch.addEventListener('click', () => {
    if (!card.hidden) return toggle(false)
    status.hidden = true
    const open = refresh()
    if (root.hidden) return
    if (open && wa.mode === 'lead') return focusForm()
    if (open && wa.mode === 'direct') return contact()
    toggle(true)
  })
  close.addEventListener('click', () => toggle(false))
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !card.hidden) toggle(false)
  })
  formLink.addEventListener('click', focusForm)
  for (const button of root.querySelectorAll('[data-contact-choice]')) {
    button.addEventListener('click', () => contact(JSON.parse(button.dataset.contactChoice)))
  }
  if (preview || !wa.delay) refresh()
  else win.setTimeout(refresh, wa.delay * 1000)
  if (!preview && wa.schedule) win.setInterval(refresh, 60000)
  return api
}
