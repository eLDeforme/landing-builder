import { useLayoutEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Monitor, Smartphone, Tablet, X, ChevronDown } from 'lucide-react'
import { bodyHTML, fontCss, siteCss } from './site'
import { setupSite } from './runtime-site.js'
import { Icon } from './controls'
import type { Project } from './model'

const devices = [
  { name: 'Escritorio', symbol: Monitor, width: 960 },
  { name: 'Tablet', symbol: Tablet, width: 768 },
  { name: 'Móvil', symbol: Smartphone, width: 390 },
]
export function Preview({
  p,
  focus,
  full,
  setFull,
  notify,
  select,
}: {
  p: Project
  focus?: string
  full: boolean
  setFull: (v: boolean) => void
  notify: (msg: string) => void
  select: (id: string) => void
}) {
  const [device, setDevice] = useState(() => (window.innerWidth < 640 ? 2 : 0))
  const [zoom, setZoom] = useState(100)
  const frame = useRef<HTMLIFrameElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState({ w: 1000, h: 720 })
  const [ready, setReady] = useState(0)
  const live = useRef({ notify, select })
  live.current = { notify, select }
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([entry]) =>
      setBounds({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    ro.observe(wrap.current!)
    return () => ro.disconnect()
  }, [])
  const width = device === 0 ? Math.max(devices[0].width, Math.floor(bounds.w)) : devices[device].width
  const scale = (Math.min(1, bounds.w / width) * zoom) / 100 || 1
  const height = Math.max(200, Math.floor(bounds.h / scale))
  useLayoutEffect(() => {
    const doc = frame.current?.contentDocument
    if (!doc?.body) return
    if (!doc.querySelector('style')) {
      doc.documentElement.lang = 'es'
      const style = doc.createElement('style')
      style.textContent = siteCss
      doc.head.append(doc.createElement('style'), style)
    }
    // Las fuentes van aparte: reescribirlas en cada cambio haría parpadear el texto.
    const fonts = doc.querySelector('style')!
    const rules = fontCss(p, true)
    if (fonts.textContent !== rules) fonts.textContent = rules
    doc.body.innerHTML = bodyHTML(p)
    setupSite(doc, true)
    doc.onkeydown = (ev) => {
      if (ev.key === 'Escape' && full) setFull(false)
    }
    doc.body.onclick = (ev) => {
      const target = ev.target as HTMLElement
      const link = target.closest('a')
      if (!link) return
      ev.preventDefault()
      const url = link.getAttribute('href') || ''
      if (url.startsWith('#')) doc.getElementById(url.slice(1))?.scrollIntoView()
      else live.current.notify('Los enlaces externos se abren en el sitio publicado.')
    }
    doc.body.ondblclick = (ev) => {
      if (full) return
      const section = (ev.target as HTMLElement).closest('[data-section]')
      if (section) live.current.select(section.id)
    }
  }, [p, ready, full])
  useLayoutEffect(() => {
    if (focus && !full)
      frame.current?.contentDocument
        ?.getElementById(focus)
        ?.scrollIntoView({ behavior: 'instant', block: 'start' })
  }, [focus, ready, full, p.id])
  return (
    <main className={'workspace' + (full ? ' preview-mode' : '')}>
      <div className="toolbar">
        <div className="resolution">
          {width} × {height} px
        </div>
        <div className="devices">
          {devices.map(({ symbol: Symbol, name }, i) => (
            <Icon
              key={i}
              title={name}
              aria-pressed={device === i}
              className={device === i ? 'selected' : ''}
              onClick={() => {
                setDevice(i)
                setZoom(100)
              }}
            >
              <Symbol />
            </Icon>
          ))}
        </div>
        <div className="line zoom">
          <label>
            <select title="Zoom" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
              {[50, 75, 90, 100, 110, 125, 150].map((v) => (
                <option key={v} value={v}>
                  {v}%
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
          <div className="separator" />
          <Icon title={full ? 'Salir de vista previa' : 'Ampliar vista'} onClick={() => setFull(!full)}>
            {full ? <Minimize /> : <Maximize />}
          </Icon>
          {full && (
            <Icon title="Volver al editor" onClick={() => setFull(false)}>
              <X />
            </Icon>
          )}
        </div>
      </div>
      <div className="stage" ref={wrap}>
        <div
          className="canvas"
          style={{ width: Math.round(width * scale), height: Math.round(height * scale) }}
        >
          <iframe
            title="Vista de la página"
            sandbox="allow-same-origin allow-forms"
            ref={frame}
            onLoad={() => setReady((n) => n + 1)}
            style={{ width, height, transform: 'scale(' + scale + ')' }}
          />
        </div>
      </div>
    </main>
  )
}
