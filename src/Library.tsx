import { useEffect, useState } from 'react'
import { Plus, Paintbrush, Image, Copy } from 'lucide-react'
import { loadProject, recent, type RecordInfo } from './projects'
import { uid, type Project, type Patch, type Section } from './model'
import { Select } from './controls'
import { resolvePhoto } from './site'

/** Project assets remain local. Only the chosen resource is copied to the destination. */
export function Library({
  p,
  patch,
  edit,
  notify,
}: {
  p: Project
  patch: Patch
  edit: (id: string) => void
  notify: (s: string) => void
}) {
  const [list, setList] = useState<RecordInfo[]>([])
  const [source, setSource] = useState('')
  const [from, setFrom] = useState<Project>()
  const [error, setError] = useState('')
  useEffect(() => {
    recent()
      .then(setList)
      .catch(() => setError('No se pudieron consultar los proyectos locales.'))
  }, [])
  useEffect(() => {
    if (!source) return
    let stopped = false
    setError('')
    loadProject(source)
      .then((value) => {
        if (!stopped) setFrom(value)
      })
      .catch(() => {
        if (!stopped) setError('No se pudo cargar el proyecto seleccionado.')
      })
    return () => {
      stopped = true
    }
  }, [source])
  const data = source ? from : p
  const hero = p.sections.find((x) => x.kind === 'hero')
  const images = new Set(
    data?.sections.flatMap((s) => [s.image, s.bgImage, ...s.items.map((i) => i.image)]).filter(Boolean),
  )
  if (data?.company.logo) images.add(data.company.logo)
  function add(s: Section) {
    const target = p.sections.find((x) => x.id === s.link)
    const copy = {
      ...s,
      id: uid(),
      name: s.name.slice(0, 3950) + (source ? '' : ' (copia)'),
      visible: true,
      link: source && s.link.startsWith('id') ? target?.id || 'form' : s.link,
    }
    const sections = [...p.sections]
    const end = sections.findIndex((x) => x.kind === 'footer')
    sections.splice(end < 0 ? sections.length : end, 0, copy)
    patch({ sections })
    edit(copy.id)
  }
  return (
    <>
      <p className="help">
        Reutiliza estilos, fotos y secciones de tus proyectos locales. Cada copia se puede editar por
        separado.
      </p>
      <Select
        label="Origen"
        value={source}
        onChange={(v) => {
          setFrom(undefined)
          setSource(v)
        }}
        options={{
          '': 'Proyecto actual',
          ...Object.fromEntries(list.filter((x) => x.id !== p.id).map((o) => [o.id, o.name])),
        }}
      />
      {error && <p className="error">{error}</p>}
      {data && (
        <>
          <div className="line">
            {[data.design.primary, data.design.accent, data.design.text, data.design.background].map(
              (color, i) => (
                <span key={i} title={color} className="color-sample" style={{ background: color }} />
              ),
            )}
          </div>
          {source && (
            <button
              className="secondary"
              onClick={() => {
                patch({ design: data.design })
                notify('Colores y tipografía aplicados')
              }}
            >
              <Paintbrush />
              Aplicar diseño
            </button>
          )}
          <h3>Imágenes</h3>
          {!images.size && <p className="help">Carga imágenes desde Negocio o Secciones para verlas aquí.</p>}
          <div className="media-grid">
            {Array.from(images).map((src, i) => (
              <div className="card" key={i}>
                <img src={resolvePhoto(src)} alt={'Imagen ' + (i + 1)} />
                {hero && (
                  <button
                    onClick={() => {
                      patch({
                        sections: p.sections.map((s) =>
                          s.id === hero.id ? { ...s, image: src, alt: '' } : s,
                        ),
                      })
                      edit(hero.id)
                    }}
                  >
                    <Image size={14} />
                    Portada
                  </button>
                )}
                <button
                  onClick={() => {
                    patch({ company: { ...p.company, logo: src } })
                    notify('Logotipo actualizado')
                  }}
                >
                  <Copy size={14} />
                  Logotipo
                </button>
              </div>
            ))}
          </div>
          <h3>Copiar sección</h3>
          {data.sections
            .filter((s) => !['header', 'footer', 'hero', 'form'].includes(s.kind))
            .map((s) => (
              <button
                className="secondary"
                key={s.id}
                disabled={p.sections.length >= 50}
                onClick={() => add(s)}
              >
                <Plus />
                <span className="ellipsis">{s.name}</span>
              </button>
            ))}
        </>
      )}
    </>
  )
}
