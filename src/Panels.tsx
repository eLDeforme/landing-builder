import { useState } from 'react'
import {
  AlignLeft,
  ArrowUpRight,
  ChartColumn,
  ChevronRight,
  CircleHelp,
  Copy,
  Eye,
  EyeOff,
  Footprints,
  GalleryHorizontalEnd,
  GalleryThumbnails,
  Image,
  Images,
  LayoutPanelTop,
  ListChecks,
  MapPin,
  MessageSquareQuote,
  PanelsTopLeft,
  PanelTop,
  PanelBottom,
  Plus,
  Send,
  TextCursorInput,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { SelectorFuente } from './SelectorFuente'
import { Back, Color, Icon, Photo, Range, Select, SortableList, Text, Toggle } from './controls'
import {
  contrast,
  item,
  section,
  sectionNames,
  templates,
  uid,
  withTemplate,
  type Patch,
  type Project,
  type Section,
} from './model'
import { resolvePhoto } from './site'

const glyphs: Record<Section['kind'], LucideIcon> = {
  header: PanelTop,
  hero: Image,
  cards: GalleryHorizontalEnd,
  about: AlignLeft,
  faq: CircleHelp,
  form: TextCursorInput,
  footer: PanelBottom,
  benefits: ListChecks,
  gallery: Images,
  reviews: MessageSquareQuote,
  stats: ChartColumn,
  cta: ArrowUpRight,
  map: MapPin,
}
type Panel = { p: Project; patch: Patch }
const specials = ['header', 'hero', 'form', 'footer']
export function Sections({
  p,
  patch,
  selected,
  edit,
  templatesOpen,
  formOpen,
}: {
  selected?: string
  edit: (id?: string) => void
  templatesOpen: () => void
  formOpen: () => void
} & Panel) {
  const s = p.sections.find((x) => x.id === selected)
  const cover = p.sections.find((x) => x.kind === 'hero')?.image
  const [adding, setAdding] = useState(false)
  function update(id: string, v: Partial<Section>) {
    patch({ sections: p.sections.map((a) => (a.id === id ? { ...a, ...v } : a)) })
  }
  function add(newSection: Section) {
    const others = p.sections.filter((x) => x.kind !== 'footer')
    if (newSection.kind === 'header') others.unshift(newSection)
    else
      others.splice(
        newSection.kind === 'hero' ? (others[0]?.kind === 'header' ? 1 : 0) : others.length,
        0,
        newSection,
      )
    patch({ sections: [...others, ...p.sections.filter((x) => x.kind === 'footer')] })
    setAdding(false)
    edit(newSection.id)
  }
  if (s)
    return (
      <div className="stack">
        <Back
          label="Secciones"
          onClick={() => {
            setAdding(false)
            edit()
          }}
        />
        <SectionSettings key={s.id} {...{ s, p, formOpen }} change={(v) => update(s.id, v)} />
        {!specials.includes(s.kind) && (
          <button
            className="secondary"
            disabled={p.sections.length >= 50}
            onClick={() => add({ ...s, id: uid(), name: s.name.slice(0, 3950) + ' (copia)' })}
          >
            <Copy size={15} />
            Duplicar sección
          </button>
        )}
        <button
          className="secondary danger"
          onClick={() => {
            patch({ sections: p.sections.filter((a) => a.id !== s.id) })
            edit()
          }}
        >
          <Trash2 size={16} />
          Eliminar sección
        </button>
      </div>
    )
  if (adding)
    return (
      <div className="stack">
        <Back label="Secciones" onClick={() => setAdding(false)} />
        <h2>Añadir sección</h2>
        {(Object.keys(sectionNames) as Section['kind'][])
          .filter((k) => !specials.includes(k) || !p.sections.some((x) => x.kind === k))
          .map((k) => {
            const Glyph = glyphs[k]
            return (
              <button
                key={k}
                className="section-row add"
                onClick={() =>
                  add(
                    section(k, {
                      title: k === 'form' ? 'Contáctanos' : sectionNames[k],
                      button:
                        k === 'form'
                          ? 'Enviar'
                          : k === 'hero'
                            ? 'Contactar'
                            : k === 'cta'
                              ? 'Escríbenos'
                              : '',
                    }),
                  )
                }
              >
                <Glyph size={17} />
                {sectionNames[k]}
                <Plus size={16} />
              </button>
            )
          })}
      </div>
    )
  return (
    <div className="sections-panel">
      <div className="panel-heading">
        <h2>Secciones</h2>
        <span className="badge">{p.sections.length}</span>
      </div>
      <div className="section-list">
        <SortableList
          items={p.sections}
          onChange={(sections) => patch({ sections })}
          render={(s, drag) => {
            const Glyph = glyphs[s.kind]
            return (
              <div className={'section-row' + (!s.visible ? ' muted' : '')}>
                {drag}
                <button className="name" onClick={() => edit(s.id)} title={'Editar ' + s.name}>
                  <Glyph size={18} />
                  <span>{s.name || sectionNames[s.kind]}</span>
                </button>
                <Icon
                  className="eye"
                  title={(s.visible ? 'Ocultar ' : 'Mostrar ') + s.name}
                  onClick={() => update(s.id, { visible: !s.visible })}
                >
                  {s.visible ? <Eye /> : <EyeOff />}
                </Icon>
                <Icon className="chevron" title={'Configurar ' + s.name} onClick={() => edit(s.id)}>
                  <ChevronRight />
                </Icon>
              </div>
            )
          }}
        />
        <button className="add-btn" disabled={p.sections.length >= 50} onClick={() => setAdding(true)}>
          <Plus size={17} />
          Añadir sección
        </button>
      </div>
      <button className="template-link" onClick={templatesOpen}>
        {cover ? (
          <img src={resolvePhoto(cover)} alt="" />
        ) : (
          <span className="template-colors" style={{ background: p.design.primary, color: p.design.accent }}>
            <PanelsTopLeft />
          </span>
        )}
        <span>
          <small>Plantilla actual</small>
          <strong>{templates[p.template]}</strong>
        </span>
        <ChevronRight size={16} />
      </button>
    </div>
  )
}

function SectionSettings({
  s,
  p,
  change,
  formOpen,
}: {
  s: Section
  p: Project
  change: (v: Partial<Section>) => void
  formOpen: () => void
}) {
  const k = s.kind
  const hasText = !['header', 'footer'].includes(k)
  const withButton = ['header', 'hero', 'cta', 'cards', 'form', 'about'].includes(k)
  const custom = !/^(id[0-9]+|form|cards)$/.test(s.link)
  return (
    <>
      <h2>{sectionNames[k]}</h2>
      <Toggle label="Mostrar sección" value={s.visible} onChange={(visible) => change({ visible })} />
      <Text label="Nombre de la sección" value={s.name} onChange={(name) => change({ name })} />
      {hasText && (
        <>
          <Toggle label="En el menú superior" value={s.inNav} onChange={(inNav) => change({ inNav })} />
          <Text label="Antetítulo" value={s.kicker} onChange={(kicker) => change({ kicker })} />
          <Text area label="Título" value={s.title} onChange={(title) => change({ title })} />
          <Text area label="Descripción" value={s.text} onChange={(text) => change({ text })} />
        </>
      )}
      {['hero', 'about'].includes(k) && (
        <>
          <Photo label="Fotografía" value={s.image} onChange={(image) => change({ image })} />
          {s.image && (
            <Text label="Descripción de imagen" value={s.alt} onChange={(alt) => change({ alt })} />
          )}
        </>
      )}
      {withButton && (
        <>
          <Text label="Texto del botón" value={s.button} onChange={(button) => change({ button })} />
          {k !== 'form' && s.button && (
            <>
              <Select
                label="Destino"
                value={
                  custom ? 'url' : p.sections.find((x) => s.link === x.kind || x.id === s.link)?.id || 'form'
                }
                options={{
                  ...Object.fromEntries(p.sections.filter((a) => a.id !== s.id).map((a) => [a.id, a.name])),
                  url: 'Enlace externo',
                }}
                onChange={(v) => {
                  change({ link: v === 'url' ? 'https://' : v })
                }}
              />
              {custom && <Text label="Enlace HTTPS" value={s.link} onChange={(link) => change({ link })} />}
            </>
          )}
        </>
      )}
      {k === 'form' && (
        <button onClick={formOpen} className="secondary">
          <TextCursorInput size={16} />
          Editar campos y acciones
        </button>
      )}
      {['header', 'footer', 'map'].includes(k) && (
        <p className="help">
          Edita el logotipo y los datos de contacto en Negocio. Puedes incluir otras secciones en el menú
          desde sus propios ajustes.
        </p>
      )}
      {['cards', 'benefits', 'reviews', 'gallery', 'stats', 'faq'].includes(k) && (
        <>
          <h3>Contenido</h3>
          <SortableList
            items={s.items}
            onChange={(items) => change({ items })}
            render={(i, drag) => {
              const update = (v: Partial<typeof i>) =>
                change({ items: s.items.map((o) => (o.id === i.id ? { ...o, ...v } : o)) })
              return (
                <div className="card stack">
                  <div className="line">
                    {drag}
                    <b className="ellipsis">{i.title || 'Elemento'}</b>
                    <Icon
                      title="Quitar elemento"
                      onClick={() => change({ items: s.items.filter((o) => o.id !== i.id) })}
                    >
                      <X />
                    </Icon>
                  </div>
                  <Text
                    label={k === 'faq' ? 'Pregunta' : 'Título'}
                    value={i.title}
                    onChange={(title) => update({ title })}
                  />
                  <Text
                    label={k === 'faq' ? 'Respuesta' : 'Texto'}
                    value={i.text}
                    area
                    onChange={(text) => update({ text })}
                  />
                  {k !== 'faq' && (
                    <Photo
                      label="Imagen"
                      max={1000}
                      value={i.image}
                      onChange={(image) => update({ image })}
                    />
                  )}
                  {i.image && (
                    <Text label="Texto alternativo" value={i.alt} onChange={(alt) => update({ alt })} />
                  )}
                </div>
              )
            }}
          />
          <button
            className="secondary"
            disabled={s.items.length >= 24}
            onClick={() => change({ items: [...s.items, item()] })}
          >
            <Plus size={15} />
            Añadir elemento
          </button>
        </>
      )}
      {hasText && (
        <Select
          label="Alineación"
          value={s.align}
          options={{ left: 'Izquierda', center: 'Centro', right: 'Derecha' }}
          onChange={(align) => change({ align })}
        />
      )}
      {k !== 'hero' && (
        <Select
          label="Fondo"
          value={s.bg}
          options={{ base: 'Fondo general', tint: 'Suave', brand: 'Color principal' }}
          onChange={(bg) => change({ bg })}
        />
      )}
      {/* En las portadas panorámicas la fotografía ya ocupa todo el fondo. */}
      {k !== 'header' && (k !== 'hero' || ['minimal', 'corporate'].includes(p.template)) && (
        <>
          <Photo label="Imagen de fondo" value={s.bgImage} onChange={(bgImage) => change({ bgImage })} />
          {s.bgImage ? (
            <>
              <Select
                label="Ajuste del fondo"
                value={s.bgMode}
                options={{ cover: 'Cubrir la sección', tile: 'Repetir como patrón' }}
                onChange={(bgMode) => change({ bgMode })}
              />
              {s.bgMode === 'tile' && (
                <Range
                  label="Tamaño del patrón (px)"
                  value={s.bgSize}
                  min={20}
                  max={800}
                  onChange={(bgSize) => change({ bgSize })}
                />
              )}
              <Range
                label="Opacidad del fondo (%)"
                value={s.bgOpacity}
                min={5}
                max={100}
                onChange={(bgOpacity) => change({ bgOpacity })}
              />
              <p className="help">Comprueba que el texto se lea bien. Baja la opacidad si hace falta.</p>
            </>
          ) : (
            <p className="help">Admite SVG y fotos. En los SVG, convierte los textos en trazados.</p>
          )}
        </>
      )}
      {k !== 'header' && (
        <Range
          label="Espaciado"
          value={s.spacing}
          min={0}
          max={140}
          onChange={(spacing) => change({ spacing })}
        />
      )}
    </>
  )
}
export function Company({ p, patch }: Panel) {
  const c = p.company
  const change = (delta: Partial<typeof c>) => patch({ company: { ...c, ...delta } })
  return (
    <div className="stack">
      <Text label="Nombre del negocio" value={c.name} onChange={(name) => change({ name })} />
      <Photo label="Logotipo" max={800} value={c.logo} onChange={(logo) => change({ logo })} />
      {!c.logo && (
        <Toggle label="Símbolo de montaña" value={c.symbol} onChange={(symbol) => change({ symbol })} />
      )}
      <h3>Contacto</h3>
      <Text label="Correo público" value={c.email} onChange={(email) => change({ email })} />
      <Text label="Teléfono" value={c.phone} onChange={(phone) => change({ phone })} />
      <Text label="Dirección" value={c.address} onChange={(address) => change({ address })} />
      <Text label="Horario" value={c.hours} onChange={(hours) => change({ hours })} />
      <Text
        label="Instagram"
        placeholder="https://"
        value={c.instagram}
        onChange={(instagram) => change({ instagram })}
      />
      <Text
        label="Facebook"
        placeholder="https://"
        value={c.facebook}
        onChange={(facebook) => change({ facebook })}
      />
      <Text label="Créditos opcionales" value={c.credit} onChange={(credit) => change({ credit })} />
      <Text area label="Aviso de privacidad" value={c.privacy} onChange={(privacy) => change({ privacy })} />
    </div>
  )
}
export function Design({ p, patch, templatesOpen }: Panel & { templatesOpen: () => void }) {
  const d = p.design
  const change = (delta: Partial<typeof d>) => patch({ design: { ...d, ...delta } })
  return (
    <div className="stack">
      <button className="secondary" onClick={templatesOpen}>
        <PanelsTopLeft size={16} />
        Cambiar plantilla
      </button>
      <h3>Colores</h3>
      <Color label="Principal" value={d.primary} onChange={(primary) => change({ primary })} />
      <Color label="Botón de portada" value={d.accent} onChange={(accent) => change({ accent })} />
      <Color label="Fondo" value={d.background} onChange={(background) => change({ background })} />
      <Color label="Texto" value={d.text} onChange={(text) => change({ text })} />
      <p className="help">
        Contraste de texto {contrast(d.text, d.background).toFixed(1)} a 1.{' '}
        {contrast(d.text, d.background) < 4.5 ? 'Prueba una combinación más legible.' : 'Buen contraste.'}
      </p>
      <Range
        label="Oscurecer portada (%)"
        min={5}
        max={85}
        value={d.overlay}
        onChange={(overlay) => change({ overlay })}
      />
      <h3>Tipografía y estilo</h3>
      <SelectorFuente
        label="Fuente de títulos"
        value={d.heading}
        muestra={p.company.name}
        onChange={(heading) => change({ heading })}
      />
      <SelectorFuente
        label="Fuente de textos"
        value={d.body}
        muestra={p.company.name}
        textos
        onChange={(body) => change({ body })}
      />
      <Range
        label="Tamaño de títulos (%)"
        min={65}
        max={140}
        value={d.titleScale}
        onChange={(titleScale) => change({ titleScale })}
      />
      <Range
        label="Radio de bordes (px)"
        min={0}
        max={50}
        value={d.radius}
        onChange={(radius) => change({ radius })}
      />
      <Toggle label="Sombras" value={d.shadow} onChange={(shadow) => change({ shadow })} />
      <Toggle label="Transiciones" value={d.animated} onChange={(animated) => change({ animated })} />
    </div>
  )
}
export function Templates({ p, patch, close }: Panel & { close: () => void }) {
  return (
    <>
      <p className="help">
        Al elegir una plantilla se aplican sus colores, tipografía y composición. Conservas el contenido y los
        campos.
      </p>
      <div className="templates">
        {(Object.keys(templates) as Project['template'][]).map((t) => {
          const d = withTemplate(p, t).design
          const Glyph = {
            impact: Image,
            conversion: Send,
            corporate: LayoutPanelTop,
            minimal: GalleryThumbnails,
            local: Footprints,
          }[t]
          return (
            <button
              key={t}
              className={'card stack ' + (t === p.template ? 'active' : '')}
              onClick={() => {
                patch(withTemplate(p, t))
                close()
              }}
            >
              <span
                style={{
                  background: d.background,
                  color: d.primary,
                  fontFamily: d.heading === 'serif' ? 'Georgia' : 'inherit',
                }}
              >
                <Glyph />
                {templates[t]}
              </span>
              <small>
                {
                  {
                    impact: 'Foto panorámica',
                    conversion: 'Acción destacada',
                    corporate: 'Portada dividida',
                    minimal: 'Líneas rectas',
                    local: 'Contenido centrado',
                  }[t]
                }
              </small>
            </button>
          )
        })}
      </div>
    </>
  )
}
