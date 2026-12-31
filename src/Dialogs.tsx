import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlertCircle,
  BadgeCheck,
  Check,
  Copy,
  Download,
  FileDown,
  FolderOpen,
  HardDrive,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Icon, Select, Text } from './controls'
import { businessProject, project, slug, templates, uid, type Project, type Patch } from './model'
import {
  backupAll,
  recent,
  loadProject,
  readProject,
  removeAll,
  removeProject,
  type RecordInfo,
} from './projects'
import { saveFile } from './desktop'
import { check, exportSite, SessionError } from './export'

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body stack">
        <div className="line spread">
          <h2>{title}</h2>
          <Icon title="Cerrar" onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Projects({
  p,
  patch,
  open,
  save,
  close,
}: {
  p: Project
  patch: Patch
  open: (p: Project) => void
  save: () => Promise<void>
  close: () => void
}) {
  const [list, setList] = useState<RecordInfo[]>([])
  const [mode, setMode] = useState<'list' | 'new' | 'duplicate' | 'clear'>('list')
  const [newName, setName] = useState('')
  const [starter, setStarter] = useState('business')
  const [template, setTemplate] = useState(p.template)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const refresh = () =>
    recent()
      .then(setList)
      .catch(() => setError('El almacenamiento local no está disponible. Guarda una copia en tu equipo.'))
  useEffect(() => {
    void refresh()
  }, [])
  /** Borra un proyecto. Si es el abierto, continúa con el más reciente o con uno en blanco. */
  async function erase(item: RecordInfo) {
    if (!(await window.confirm('¿Eliminar la copia local de «' + item.name + '»?'))) return
    try {
      if (item.id === p.id) {
        const next = list.find((x) => x.id !== p.id)
        const value = next ? await loadProject(next.id) : businessProject('Mi proyecto', p.template)
        await removeProject(item.id)
        open(value)
      } else {
        await removeProject(item.id)
        void refresh()
      }
    } catch {
      setError('No se pudo eliminar el proyecto.')
    }
  }
  if (mode === 'clear')
    return (
      <div className="stack">
        <p>
          Se borrarán <b>{list.length === 1 ? '1 proyecto' : list.length + ' proyectos'}</b> de este
          navegador. No se puede deshacer. Descarga antes una copia si quieres conservarlos.
        </p>
        <button
          className="secondary"
          onClick={async () => {
            try {
              await saveFile(await backupAll(), 'mis-proyectos.zip')
            } catch {
              setError('No se pudo preparar la copia. Guarda cada proyecto por separado.')
            }
          }}
        >
          <Download />
          Descargar copia de todos
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="line end">
          <button className="secondary" onClick={() => setMode('list')}>
            Volver
          </button>
          <button
            className="secondary danger"
            onClick={async () => {
              try {
                await removeAll()
                open(businessProject('Mi proyecto', p.template))
              } catch {
                setError('No se pudieron borrar los proyectos.')
              }
            }}
          >
            <Trash2 />
            Borrar todos
          </button>
        </div>
      </div>
    )
  if (mode !== 'list')
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!newName.trim()) return
          if (mode === 'new') {
            const data =
              starter === 'business'
                ? businessProject(newName.trim(), template)
                : project(newName.trim(), template)
            open(data)
          } else open({ ...p, id: uid(), name: newName.trim() })
        }}
      >
        <Text
          label={mode === 'new' ? 'Nombre del nuevo proyecto' : 'Nombre de la copia'}
          value={newName}
          maxLength={120}
          onChange={setName}
        />
        {mode === 'new' && (
          <>
            <Select label="Plantilla" value={template} options={templates} onChange={setTemplate} />
            <Select
              label="Contenido inicial"
              value={starter}
              onChange={setStarter}
              options={{
                business: 'Estructura básica para mi negocio',
                demo: 'Ejemplo con fotos de la Patagonia',
              }}
            />
            <p className="help">Puedes cambiar las secciones, el diseño y los campos en cualquier momento.</p>
          </>
        )}
        <div className="line end">
          <button type="button" className="secondary" onClick={() => setMode('list')}>
            Volver
          </button>
          <button className="primary" disabled={!newName.trim()}>
            Crear proyecto
          </button>
        </div>
      </form>
    )
  return (
    <>
      <Text label="Proyecto actual" value={p.name} maxLength={120} onChange={(name) => patch({ name })} />
      <div className="line wrap">
        <button className="primary" onClick={() => setMode('new')}>
          <Plus />
          Nuevo
        </button>
        <button
          className="secondary"
          onClick={() => {
            setName(p.name.slice(0, 112) + ' (copia)')
            setMode('duplicate')
          }}
        >
          <Copy />
          Duplicar
        </button>
        <button className="secondary" onClick={() => file.current?.click()}>
          <Upload />
          Abrir .landing
        </button>
        <input
          ref={file}
          type="file"
          aria-label="Importar proyecto"
          hidden
          accept=".landing,application/json"
          onChange={async (e) => {
            const input = e.target.files?.[0]
            e.target.value = ''
            if (input)
              try {
                open(await readProject(input))
              } catch (err) {
                setError((err as Error).message)
              }
          }}
        />
      </div>
      <h3 className="line">
        <HardDrive size={17} />
        Guardados en este dispositivo
      </h3>
      <div className="stack local-list">
        {list.map((item) => (
          <div key={item.id} className="line">
            <button
              className="entry line"
              onClick={async () => {
                if (item.id === p.id) close()
                else
                  try {
                    open(await loadProject(item.id))
                  } catch {
                    setError('No se pudo abrir el proyecto.')
                  }
              }}
            >
              <FolderOpen size={17} />
              <span className="ellipsis">{item.id === p.id ? p.name : item.name}</span>
              {item.id === p.id ? (
                <Check size={17} />
              ) : (
                <small>{new Date(item.time).toLocaleDateString('es-CL')}</small>
              )}
            </button>
            <Icon title={'Eliminar ' + item.name} onClick={() => erase(item)}>
              <Trash2 />
            </Icon>
          </div>
        ))}
      </div>
      <p className="help">
        Cada navegador y la aplicación de escritorio guardan sus propios proyectos. Usa un archivo .landing
        para llevarte una copia editable con tus recursos.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="secondary" onClick={save}>
        <Save />
        Guardar archivo .landing
      </button>
      <button className="secondary danger" onClick={() => setMode('clear')}>
        <Trash2 />
        Borrar todos mis proyectos
      </button>
    </>
  )
}
export function ExportDialog({ p, close }: { p: Project; close: () => void }) {
  const { errors, warnings, form } = check(p)
  const [mode, setMode] = useState('new')
  const [result, setResult] = useState<{ key: string } | null>(null)
  const [copy, setCopy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setBusy(true)
    setError('')
    try {
      const { key, zipFile } = await exportSite(p, mode === 'update')
      if (await saveFile(zipFile, slug(p.name) + (mode === 'update' ? '-actualizacion' : '') + '.zip'))
        setResult({ key })
    } catch (err) {
      console.error(err)
      setError(
        err instanceof SessionError
          ? err.message
          : 'No se pudo generar el ZIP. Comprueba los archivos y el espacio disponible.',
      )
    } finally {
      setBusy(false)
    }
  }
  if (result)
    return (
      <>
        <h3 className="line">
          <BadgeCheck size={20} />
          ZIP preparado para Enhance
        </h3>
        <p className="help">
          Sigue la guía INSTALACION.txt. Extrae el paquete en la carpeta que contiene la raíz web del dominio.
          La carpeta <strong>landing_private</strong> debe quedar fuera del acceso público.
        </p>
        {result.key ? (
          <>
            <p>
              Guarda esta clave ahora. La necesitarás una vez en <b>/api/instalar.php</b> para probar y
              configurar el correo por HTTPS.
            </p>
            <div className="line">
              <input
                aria-label="Clave de instalación"
                readOnly
                value={result.key}
                onFocus={(e) => e.target.select()}
              />
              <Icon
                title="Copiar clave"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.key)
                    setCopy(true)
                  } catch {
                    setError('Selecciona la clave para copiarla manualmente.')
                  }
                }}
              >
                {copy ? <Check /> : <Copy />}
              </Icon>
            </div>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await saveFile(new Blob([result.key], { type: 'text/plain' }), slug(p.name) + '-clave.txt')
                } catch {
                  setError('No se pudo guardar la clave. Cópiala manualmente.')
                }
              }}
            >
              <FileDown />
              Guardar clave por separado
            </button>
            <p className="help">
              La clave no está en el ZIP. Si la pierdes antes de instalar, exporta una instalación nueva y usa
              el nuevo paquete.
            </p>
          </>
        ) : (
          <p>
            {form
              ? 'La actualización conserva el archivo privado de configuración SMTP.'
              : 'Esta exportación es estática y no incluye la API de envío.'}
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <button className="primary" onClick={close}>
          Listo
        </button>
      </>
    )
  return (
    <>
      <div className="line hosting">
        <ShieldCheck size={21} />
        <div>
          <strong>Enhance · LiteSpeed</strong>
          <small>{form ? 'PHP 8.3+ · HTTPS · SMTP cifrado' : 'HTML estático'}</small>
        </div>
      </div>
      {form && (
        <Select
          label="Tipo de publicación"
          options={{ new: 'Instalación nueva', update: 'Actualización de una landing instalada' }}
          value={mode}
          onChange={setMode}
        />
      )}
      {form && (
        <p className="help">
          {mode === 'new'
            ? 'Se genera una clave de instalación de un solo uso. El correo y la contraseña se configuran en el hosting.'
            : 'Se conserva la cuenta SMTP. Usa esta opción solo después de completar la instalación inicial.'}
        </p>
      )}
      <div className="checks">
        {errors.map((text) => (
          <p className="error" key={text}>
            <AlertCircle />
            {text}
          </p>
        ))}
        {!errors.length && (
          <p>
            <Check />
            El proyecto está listo para exportar.
          </p>
        )}
        {warnings.map((text) => (
          <p className="warn" key={text}>
            <AlertCircle />
            {text}
          </p>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy || !!errors.length} onClick={download}>
        <Download />
        {busy ? 'Preparando archivos…' : 'Descargar ZIP'}
      </button>
    </>
  )
}
