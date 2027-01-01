import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Building2,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  CreditCard,
  Download,
  Eye,
  FolderOpen,
  Globe,
  Layers3,
  MessageCircle,
  Moon,
  Palette,
  PanelsTopLeft,
  Redo2,
  Save,
  Search,
  Sun,
  TextCursorInput,
  Undo2,
  UserRound,
  X,
} from 'lucide-react'
import { project, slug, type Project } from './model'
import { firstProject, persist, serializeProject } from './projects'
import { saveFile } from './desktop'
import { Company, Sections, Templates } from './Panels'
import { Design } from './DesignPanel'
import { Library } from './Library'
import { FormPanel } from './FormPanel'
import { SeoPanel, WhatsAppPanel } from './WidgetPanels'
import { Icon } from './controls'
import { Preview } from './Preview'
import { ExportDialog, Modal, Projects } from './Dialogs'
import './editor.css'

// El servidor añade esta etiqueta al abrir el editor con una cuenta. Las copias locales no la tienen.
const account = document.querySelector<HTMLMetaElement>('meta[name="lb-cuenta"]')?.content
// Solo aparece si el servidor tiene el complemento premium y la persona puede usarlo.
const premium = !!document.querySelector('meta[name="lb-premium"]')

const tabs = {
  sections: ['Secciones', Layers3],
  design: ['Diseño', Palette],
  company: ['Negocio', Building2],
  form: ['Formulario', TextCursorInput],
  wa: ['WhatsApp', MessageCircle],
  seo: ['SEO', Search],
  library: ['Recursos', PanelsTopLeft],
} as const
const dialogs = {
  projects: 'Mis proyectos',
  templates: 'Plantillas',
  export: 'Exportar sitio',
  help: 'Guía del editor',
}
type Tab = keyof typeof tabs
type Dialog = keyof typeof dialogs
function Editor({ initial }: { initial: Project }) {
  const [p, set] = useState(initial)
  const [tab, setTab] = useState<Tab>('sections')
  const [selected, select] = useState<string>()
  const [full, setFull] = useState(false)
  const [panel, setPanel] = useState(window.innerWidth > 840)
  const [dialog, setDialog] = useState<Dialog>()
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('lb-theme') === 'dark'
    } catch {
      return false
    }
  })
  const [toast, setToast] = useState('')
  const [status, setStatus] = useState('Guardando…')
  const history = useRef<{ prev: Project[]; next: Project[] }>({ prev: [], next: [] })
  const timer = useRef<number>(0)
  const scroll = useRef<HTMLDivElement>(null)
  const close = () => setDialog(undefined)
  function notify(msg: string) {
    clearTimeout(timer.current)
    setToast(msg)
    timer.current = window.setTimeout(() => setToast(''), 3600)
  }
  function go(next: Tab, id?: string) {
    setTab(next)
    select(id)
    setPanel(true)
    scroll.current?.scrollTo(0, 0)
  }
  function open(value: Project) {
    history.current = { prev: [], next: [] }
    set(value)
    close()
    go('sections')
  }
  function patch(delta: Partial<Project>) {
    history.current = { prev: [...history.current.prev.slice(-59), p], next: [] }
    set({ ...p, ...delta })
  }
  function move(redo: boolean) {
    const { prev, next } = history.current
    const entry = redo ? next.pop() : prev.pop()
    if (!entry) return
    if (redo) prev.push(p)
    else next.push(p)
    set(entry)
  }
  async function save() {
    try {
      if (await saveFile(serializeProject(p), slug(p.name) + '.landing')) notify('Copia editable guardada')
    } catch (err) {
      notify('No se pudo guardar la copia. Revisa los campos y el tamaño del proyecto.')
    }
  }
  useEffect(() => {
    let stale = false
    setStatus('Guardando…')
    persist(p).then(
      () => {
        if (!stale) setStatus('Guardado')
      },
      () => {
        if (!stale) setStatus('Error al guardar')
      },
    )
    return () => {
      stale = true
    }
  }, [p])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialog) {
        if (full) setFull(false)
        else if (window.innerWidth <= 840) setPanel(false)
      }
      if (!(e.metaKey || e.ctrlKey)) return
      const k = e.key.toLowerCase()
      if (k === 's') {
        e.preventDefault()
        void save()
      }
      if (dialog || (e.target as HTMLElement)?.matches?.('input,textarea')) return
      if (['z', 'y'].includes(k)) {
        e.preventDefault()
        move(e.shiftKey || k === 'y')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const query = window.matchMedia('(max-width: 840px)')
    const onChange = () => setPanel(!query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  const props = { p, patch }
  const templatesOpen = () => setDialog('templates')
  const focus =
    tab === 'sections'
      ? selected
      : tab === 'form'
        ? p.sections.find((x) => x.kind === 'form')?.id
        : tab === 'wa'
          ? undefined
          : // En «Diseño» se sigue la sección abierta; sin una, no se mueve la vista al tocar lo global.
            tab === 'design'
            ? selected
            : p.sections[0]?.id
  return (
    <div className={'app' + (theme ? ' dark' : '') + (full ? ' full' : '') + (panel ? ' panel-open' : '')}>
      <header className="topbar">
        <button className="brand" onClick={() => setDialog('projects')} title="Proyectos">
          <img src="./brand.svg" alt="" />
          <strong>Landing Builder</strong>
        </button>
        <div className="separator" />
        <button className="project-title" onClick={() => setDialog('projects')} title="Mis proyectos">
          <span>{p.name || 'Sin título'}</span>
          <ChevronDown size={16} />
        </button>
        <div className="undo-group line">
          <Icon title="Deshacer" disabled={!history.current.prev.length} onClick={() => move(false)}>
            <Undo2 />
          </Icon>
          <Icon title="Rehacer" disabled={!history.current.next.length} onClick={() => move(true)}>
            <Redo2 />
          </Icon>
        </div>
        <div className="flex-space" />
        <span
          title="Guardado automático local"
          className={'status' + (status === 'Error al guardar' ? ' error' : '')}
        >
          <CheckCheck size={17} />
          {status}
        </span>
        <Icon title="Guardar archivo .landing" onClick={save}>
          <Save />
        </Icon>
        <div className="separator narrow" />
        <button className="secondary" title="Vista previa" onClick={() => setFull(true)}>
          <Eye />
          <span>Vista previa</span>
        </button>
        <button className="primary" title="Exportar ZIP" onClick={() => setDialog('export')}>
          <Download />
          <span>Exportar ZIP</span>
        </button>
      </header>
      <div className="main-body">
        <aside className="rail">
          {(Object.keys(tabs) as Tab[]).map((t) => {
            const [label, Symbol] = tabs[t]
            return (
              <button
                key={t}
                title={label}
                aria-pressed={tab === t && panel}
                className={tab === t && panel ? 'active' : ''}
                onClick={() => {
                  if (tab === t && panel && window.innerWidth <= 840) setPanel(false)
                  else go(t)
                }}
              >
                <Symbol />
                {label}
              </button>
            )
          })}
          {premium && (
            <button title="QR y tarjeta de presentación" onClick={() => window.location.assign('premium/')}>
              <CreditCard />
              Premium
            </button>
          )}
          <div className="flex-space" />
          <Icon title="Mis proyectos" onClick={() => setDialog('projects')}>
            <FolderOpen />
          </Icon>
          <Icon
            title={theme ? 'Modo claro' : 'Modo oscuro'}
            onClick={() => {
              setTheme(!theme)
              try {
                localStorage.setItem('lb-theme', theme ? 'light' : 'dark')
              } catch {
                /* local only */
              }
            }}
          >
            {theme ? <Sun /> : <Moon />}
          </Icon>
          <Icon title="Ayuda" onClick={() => setDialog('help')}>
            <CircleHelp />
          </Icon>
          {account && (
            <Icon title={'Cuenta de ' + account} onClick={() => window.location.assign('cuenta')}>
              <UserRound />
            </Icon>
          )}
        </aside>
        {panel && (
          <aside className="panel" ref={scroll}>
            <Icon className="mobile-close" title="Cerrar panel" onClick={() => setPanel(false)}>
              <X />
            </Icon>
            {tab === 'sections' ? (
              <Sections
                key={p.id}
                {...props}
                selected={selected}
                edit={(id) => go('sections', id)}
                formOpen={() => go('form')}
                designOpen={(id) => go('design', id)}
                templatesOpen={templatesOpen}
              />
            ) : (
              <div key={tab + p.id} className="stack">
                <h2>{tab === 'seo' ? 'SEO y campañas' : tabs[tab][0]}</h2>
                {tab === 'company' ? (
                  <Company {...props} />
                ) : tab === 'design' ? (
                  <Design {...props} templatesOpen={templatesOpen} selected={selected} select={select} />
                ) : tab === 'form' ? (
                  <FormPanel {...props} />
                ) : tab === 'wa' ? (
                  <WhatsAppPanel {...props} />
                ) : tab === 'library' ? (
                  <Library {...props} notify={notify} edit={(id) => go('sections', id)} />
                ) : (
                  <SeoPanel {...props} />
                )}
              </div>
            )}
          </aside>
        )}
        <Preview
          key={p.id}
          {...{ p, focus, full, setFull, notify }}
          select={(id) => (tab === 'design' && panel ? select(id) : go('sections', id))}
        />
      </div>
      {dialog && (
        <Modal title={dialogs[dialog]} close={close}>
          {dialog === 'projects' ? (
            <Projects {...props} open={open} save={save} close={close} />
          ) : dialog === 'templates' ? (
            <Templates {...props} close={close} />
          ) : dialog === 'export' ? (
            <ExportDialog p={p} close={close} />
          ) : (
            <>
              <h3 className="line">
                <PanelsTopLeft />
                Personaliza la página
              </h3>
              <p>
                Haz doble clic en una sección de la vista para editarla o abre su fila. Arrastra el asa para
                cambiar el orden. Con teclado, selecciónala con espacio, usa las flechas y confirma con
                espacio.
              </p>
              <h3 className="line">
                <Save />
                Conserva una copia
              </h3>
              <p>
                Los proyectos se guardan en este dispositivo. Usa Ctrl + S para guardar un archivo editable.
                Deshaz con Ctrl + Z y rehazlo con Ctrl + Mayús + Z.
              </p>
              <h3 className="line">
                <Globe />
                Prueba y publica
              </h3>
              <p>
                Los envíos y enlaces externos se simulan en la vista previa. Exporta el ZIP para publicar y
                configura la cuenta SMTP en el servidor con la clave única. Sustituye los datos ficticios y
                comprueba los textos de privacidad.
              </p>
            </>
          )}
        </Modal>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
firstProject()
  .catch(() => project())
  .then((initial) => root.render(<Editor initial={initial} />))
