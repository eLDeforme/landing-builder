import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronDown, PanelsTopLeft, RotateCcw } from 'lucide-react'
import {
  contrast,
  foreground,
  sectionNames,
  type Patch,
  type Project,
  type Section,
  type SectionStyle,
} from './model'
import { Color, Icon, Photo, Range, Select, Toggle } from './controls'
import { SelectorFuente } from './SelectorFuente'

const weights = {
  auto: 'Según la plantilla',
  '300': 'Fina',
  '400': 'Normal',
  '500': 'Media',
  '600': 'Seminegrita',
  '700': 'Negrita',
  '800': 'Extra negrita',
}
const cases = { none: 'Como se escribe', uppercase: 'MAYÚSCULAS' }

/** Grupo desplegable. Sin `open` se maneja solo; con `open` lo controla quien lo usa. */
export function Group({
  title,
  hint,
  open,
  initial = false,
  onToggle,
  children,
}: {
  title: string
  hint?: string
  open?: boolean
  initial?: boolean
  onToggle?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (open === undefined) ref.current!.open = initial
  }, [])
  // Al abrir una sección larga su encabezado debe quedar a la vista.
  useEffect(() => {
    if (open) ref.current!.scrollIntoView({ block: 'nearest' })
  }, [open])
  return (
    <details ref={ref} className={onToggle ? 'group section' : 'group'} open={open}>
      <summary
        onClick={(e) => {
          if (!onToggle) return
          e.preventDefault()
          onToggle()
        }}
      >
        <span>{title}</span>
        {hint && <small>{hint}</small>}
        <ChevronDown size={16} />
      </summary>
      {open !== false && <div className="stack">{children}</div>}
    </details>
  )
}

/** Tamaño, separación e interlineado. Lo comparten el diseño global y cada sección. */
function TypeRanges({
  kind,
  global,
  own,
  change,
}: {
  kind: 'title' | 'text'
  global: Project['design']
  /** Valores propios de la sección. Sin ellos se edita el diseño global. */
  own?: SectionStyle
  change: (delta: Partial<SectionStyle>) => void
}) {
  const names = kind === 'title' ? 'títulos' : 'textos'
  const range = (
    key: `${typeof kind}${'Scale' | 'Tracking' | 'Leading'}`,
    label: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <Range
      label={label}
      min={min}
      max={max}
      step={step}
      value={own?.[key] ?? global[key]}
      onChange={(value) => change({ [key]: value })}
      onReset={own?.[key] === undefined ? undefined : () => change({ [key]: undefined })}
    />
  )
  return (
    <>
      {range(
        `${kind}Scale`,
        `Tamaño de ${names} (%)`,
        kind === 'title' ? 50 : 70,
        kind === 'title' ? 180 : 160,
        1,
      )}
      {range(`${kind}Tracking`, `Espacio entre letras de ${names} (%)`, -10, 40, 0.1)}
      {range(`${kind}Leading`, `Espacio entre líneas de ${names}`, 0.8, 2.6, 0.01)}
    </>
  )
}

/** Alineación, fondo y espaciado. También se muestra al editar el contenido de la sección. */
export function SectionLayout({
  s,
  p,
  change,
}: {
  s: Section
  p: Project
  change: (v: Partial<Section>) => void
}) {
  const k = s.kind
  return (
    <>
      {!['header', 'footer'].includes(k) && (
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

/** Un color de la sección: usa el global hasta que se elige otro. */
function OwnColor({
  label,
  value,
  base,
  change,
}: {
  label: string
  value?: string
  base: string
  change: (v?: string) => void
}) {
  return (
    <div className="line own-color">
      <Color label={label} value={value ?? base} onChange={change} />
      <Icon title={'Usar el valor global: ' + label} disabled={value === undefined} onClick={() => change()}>
        <RotateCcw />
      </Icon>
    </div>
  )
}

function SectionDesign({ s, p, change }: { s: Section; p: Project; change: (v: Partial<Section>) => void }) {
  const d = p.design
  const own = s.style
  const style = (delta: Partial<SectionStyle>) =>
    // Lo que vuelve al valor global se elimina, para que siga sus cambios futuros.
    change({
      style: Object.fromEntries(Object.entries({ ...own, ...delta }).filter(([, v]) => v !== undefined)),
    })
  const photoHero = s.kind === 'hero' && !['minimal', 'corporate'].includes(p.template)
  const fill = own.background ?? (s.bg === 'brand' ? d.primary : d.background)
  // Mismo criterio que `sectionColors`: con un fondo propio, el texto se ajusta para que se lea.
  const ink =
    own.text ??
    (photoHero
      ? '#ffffff'
      : own.background
        ? foreground(own.background)
        : s.bg === 'brand'
          ? foreground(d.primary)
          : d.text)
  const titles = s.kind !== 'footer' && s.kind !== 'header'
  return (
    <>
      <SectionLayout {...{ s, p, change }} />
      <h3>Colores</h3>
      {!photoHero && (
        <OwnColor
          label="Color de fondo"
          value={own.background}
          base={fill}
          change={(background) => style({ background })}
        />
      )}
      <OwnColor label="Color de textos" value={own.text} base={ink} change={(text) => style({ text })} />
      {titles && (
        <OwnColor
          label="Color de títulos"
          value={own.title}
          base={ink}
          change={(title) => style({ title })}
        />
      )}
      <OwnColor
        label="Color de botones"
        value={own.button}
        base={d.primary}
        change={(button) => style({ button })}
      />
      {!photoHero && own.text && contrast(own.text, fill) < 4.5 && (
        <p className="error">El texto se distingue poco del fondo.</p>
      )}
      {titles && (
        <>
          <h3>Títulos</h3>
          <SelectorFuente
            label="Fuente de títulos"
            value={own.heading ?? d.heading}
            muestra={s.title || p.company.name}
            onChange={(heading) => style({ heading })}
            onReset={own.heading ? () => style({ heading: undefined }) : undefined}
          />
          <Select
            label="Grosor de títulos"
            value={own.titleWeight ?? 'global'}
            options={{ global: 'Usar el global', ...weights }}
            onChange={(v) =>
              style({ titleWeight: v === 'global' ? undefined : (v as SectionStyle['titleWeight']) })
            }
          />
          <TypeRanges kind="title" global={d} own={own} change={style} />
        </>
      )}
      <h3>Textos</h3>
      <SelectorFuente
        label="Fuente de textos"
        value={own.body ?? d.body}
        muestra={s.text || p.company.name}
        textos
        onChange={(body) => style({ body })}
        onReset={own.body ? () => style({ body: undefined }) : undefined}
      />
      <TypeRanges kind="text" global={d} own={own} change={style} />
      <button className="secondary" disabled={!Object.keys(own).length} onClick={() => change({ style: {} })}>
        <RotateCcw size={15} />
        Volver todo al diseño global
      </button>
    </>
  )
}

export function Design({
  p,
  patch,
  templatesOpen,
  selected,
  select,
}: {
  p: Project
  patch: Patch
  templatesOpen: () => void
  /** Sección abierta. La vista previa se desplaza hasta ella. */
  selected?: string
  select: (id?: string) => void
}) {
  const d = p.design
  const change = (delta: Partial<typeof d>) => patch({ design: { ...d, ...delta } })
  return (
    <div className="stack">
      <button className="secondary" onClick={templatesOpen}>
        <PanelsTopLeft size={16} />
        Cambiar plantilla
      </button>
      <h3>Global</h3>
      <p className="help">Se aplica a toda la página.</p>
      <Group title="Colores" initial>
        <Color label="Principal" value={d.primary} onChange={(primary) => change({ primary })} />
        <Color label="Botón de portada" value={d.accent} onChange={(accent) => change({ accent })} />
        <Color label="Fondo" value={d.background} onChange={(background) => change({ background })} />
        <Color label="Texto" value={d.text} onChange={(text) => change({ text })} />
        <p className="help">
          Contraste de texto {contrast(d.text, d.background).toFixed(1)} a 1.{' '}
          {contrast(d.text, d.background) < 4.5 ? 'Prueba una combinación más legible.' : 'Buen contraste.'}
        </p>
      </Group>
      <Group title="Títulos">
        <SelectorFuente
          label="Fuente de títulos"
          value={d.heading}
          muestra={p.company.name}
          onChange={(heading) => change({ heading })}
        />
        <Select
          label="Grosor de títulos"
          value={d.titleWeight}
          options={weights}
          onChange={(titleWeight) => change({ titleWeight })}
        />
        <Select
          label="Mayúsculas en títulos"
          value={d.titleCase}
          options={cases}
          onChange={(titleCase) => change({ titleCase })}
        />
        <TypeRanges kind="title" global={d} change={(v) => change(v as Partial<typeof d>)} />
      </Group>
      <Group title="Textos">
        <SelectorFuente
          label="Fuente de textos"
          value={d.body}
          muestra={p.company.name}
          textos
          onChange={(body) => change({ body })}
        />
        <TypeRanges kind="text" global={d} change={(v) => change(v as Partial<typeof d>)} />
      </Group>
      <Group title="Botones">
        <Select
          label="Forma de botones"
          value={d.buttonShape}
          options={{ auto: 'Según la plantilla', square: 'Recta', round: 'Redondeada', pill: 'Píldora' }}
          onChange={(buttonShape) => change({ buttonShape })}
        />
        <Select
          label="Estilo de botones"
          value={d.buttonStyle}
          options={{ solid: 'Relleno', outline: 'Solo contorno' }}
          onChange={(buttonStyle) => change({ buttonStyle })}
        />
        <Select
          label="Mayúsculas en botones"
          value={d.buttonCase}
          options={cases}
          onChange={(buttonCase) => change({ buttonCase })}
        />
      </Group>
      <Group title="Espacios y ancho">
        <Range
          label="Ancho del contenido (px)"
          min={800}
          max={1600}
          step={10}
          value={d.width}
          onChange={(width) => change({ width })}
        />
        <Range
          label="Aire entre secciones (%)"
          min={40}
          max={200}
          value={d.space}
          onChange={(space) => change({ space })}
        />
      </Group>
      <Group title="Imágenes y efectos">
        <Range
          label="Oscurecer portada (%)"
          min={5}
          max={85}
          value={d.overlay}
          onChange={(overlay) => change({ overlay })}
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
      </Group>
      <h3>Por sección</h3>
      <p className="help">Lo que cambies aquí reemplaza al diseño global solo en esa sección.</p>
      {p.sections.map((s) => {
        const own = Object.keys(s.style).length
        return (
          <Group
            key={s.id}
            title={s.name || sectionNames[s.kind]}
            hint={!s.visible ? 'Oculta' : own ? `${own} ${own === 1 ? 'cambio' : 'cambios'}` : undefined}
            open={selected === s.id}
            onToggle={() => select(selected === s.id ? undefined : s.id)}
          >
            <SectionDesign
              s={s}
              p={p}
              change={(v) => patch({ sections: p.sections.map((x) => (x.id === s.id ? { ...x, ...v } : x)) })}
            />
          </Group>
        )
      })}
    </div>
  )
}
