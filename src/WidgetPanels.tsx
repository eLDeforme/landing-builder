import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Icon, Photo, Range, Select, Text, Toggle } from './controls'
import { contactOption, secureUrl, type Project, type Patch } from './model'
import { marketingSettings } from './widgets'

type Props = { p: Project; patch: Patch }
type WhatsApp = Project['wa']
type Option = WhatsApp['options'][number]
type Update = (next: Partial<WhatsApp>) => void

const modes = {
  direct: 'Chat directo',
  menu: 'Menú de consultas',
  team: 'Varios asesores',
  lead: 'Captar datos antes del chat',
}

const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat('es', { timeZone: zone })
    return true
  } catch {
    return false
  }
}
const validPhone = (n: string) => /^[1-9]\d{6,14}$/.test(n.replace(/[+ ()-]/g, ''))

function Contacts({ wa, update }: { wa: WhatsApp; update: Update }) {
  const team = wa.mode === 'team'
  const { options } = wa
  function edit(id: string, data: Partial<Option>) {
    update({ options: options.map((o) => (o.id === id ? { ...o, ...data } : o)) })
  }
  function move(index: number, dir: number) {
    const next = [...options]
    const [entry] = next.splice(index, 1)
    next.splice(index + dir, 0, entry)
    update({ options: next })
  }
  return (
    <>
      <h3>{team ? 'Asesores' : 'Opciones del menú'}</h3>
      {options.map((o, i) => (
        <details key={o.id}>
          <summary>{o.label || (team ? 'Asesor' : 'Opción') + ' ' + (i + 1)}</summary>
          <div className="stack">
            <Text
              label={team ? 'Nombre' : 'Consulta'}
              value={o.label}
              onChange={(label) => edit(o.id, { label })}
            />
            {team && (
              <>
                <Text label="Cargo o departamento" value={o.role} onChange={(role) => edit(o.id, { role })} />
                <Photo
                  label="Foto del asesor"
                  max={400}
                  value={o.image}
                  onChange={(image) => edit(o.id, { image })}
                />
              </>
            )}
            <Text
              label="Número alternativo"
              type="tel"
              placeholder={wa.number || 'Usar el principal'}
              value={o.number}
              onChange={(number) => edit(o.id, { number })}
            />
            {o.number && !validPhone(o.number) && <p className="help">Incluye el código de país.</p>}
            <Text
              area
              label="Mensaje"
              placeholder="Usar el mensaje principal"
              value={o.message}
              onChange={(message) => edit(o.id, { message })}
            />
            <div className="line">
              <Icon title="Subir" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={16} />
              </Icon>
              <Icon title="Bajar" disabled={i === options.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={16} />
              </Icon>
              <Icon
                title="Eliminar"
                onClick={() => update({ options: options.filter((x) => x.id !== o.id) })}
              >
                <Trash2 size={16} />
              </Icon>
            </div>
          </div>
        </details>
      ))}
      <button
        type="button"
        className="secondary"
        disabled={options.length >= 15}
        onClick={() =>
          update({ options: [...options, contactOption(team ? 'Nuevo asesor' : 'Nueva consulta')] })
        }
      >
        <Plus size={16} />
        {team ? 'Añadir asesor' : 'Añadir opción'}
      </button>
      {options.length === 0 && <p className="help">Añade al menos una opción para publicar este menú.</p>}
    </>
  )
}

function Schedule({ wa, update }: { wa: WhatsApp; update: Update }) {
  return (
    <details>
      <summary>Horario de atención</summary>
      <div className="stack">
        <Toggle label="Aplicar horario" value={wa.schedule} onChange={(schedule) => update({ schedule })} />
        {wa.schedule && (
          <>
            <div
              role="group"
              aria-label="Días de atención"
              style={{ display: 'flex', justifyContent: 'space-between' }}
            >
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const selected = wa.days.includes(day)
                return (
                  <label
                    key={day}
                    title={days[day]}
                    style={{
                      display: 'grid',
                      gap: 5,
                      justifyItems: 'center',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    {days[day].slice(0, 2)}
                    <input
                      type="checkbox"
                      aria-label={days[day]}
                      checked={selected}
                      onChange={() =>
                        update({ days: selected ? wa.days.filter((d) => d !== day) : [...wa.days, day] })
                      }
                    />
                  </label>
                )
              })}
            </div>
            {!wa.days.length && <p className="help">Selecciona los días de atención.</p>}
            <Text type="time" label="Apertura" value={wa.open} onChange={(open) => update({ open })} />
            <Text type="time" label="Cierre" value={wa.close} onChange={(close) => update({ close })} />
            {wa.open === wa.close && wa.open && (
              <p className="help">Con ambas horas iguales, la atención dura todo el día seleccionado.</p>
            )}
            <Text
              label="Zona horaria"
              value={wa.zone}
              placeholder="America/Santiago"
              onChange={(zone) => update({ zone })}
            />
            {!validZone(wa.zone) && (
              <p className="help">Zona horaria desconocida. Prueba con America/Santiago.</p>
            )}
            <Select
              label="Fuera de horario"
              value={wa.afterHours}
              options={{
                hide: 'Ocultar el botón',
                notice: 'Mostrar un aviso',
                form: 'Ofrecer el formulario',
              }}
              onChange={(afterHours) => update({ afterHours })}
            />
            {wa.afterHours !== 'hide' && (
              <Text
                area
                label="Aviso al visitante"
                value={wa.closed}
                onChange={(closed) => update({ closed })}
              />
            )}
          </>
        )}
      </div>
    </details>
  )
}

export function WhatsAppPanel({ p, patch }: Props) {
  const { wa } = p
  const update: Update = (next) => patch({ wa: { ...wa, ...next } })
  const needsForm = wa.mode === 'lead' || (wa.schedule && wa.afterHours === 'form')
  return (
    <div className="stack">
      <Toggle label="Botón flotante" value={wa.enabled} onChange={(enabled) => update({ enabled })} />
      {!wa.enabled && (
        <p className="help">
          {p.form.action === 'whatsapp'
            ? 'El formulario ofrece continuar por WhatsApp después del envío. Puedes configurarlo aquí sin mostrar el botón flotante.'
            : 'Activa el botón para ofrecer un chat directo, un menú de consultas o un equipo de asesores.'}
        </p>
      )}
      {wa.enabled && (
        <Select
          label="Al pulsar el botón"
          value={wa.mode}
          options={modes}
          onChange={(mode) => update({ mode })}
        />
      )}
      {wa.enabled && needsForm && (
        <>
          {!p.sections.some((s) => s.kind === 'form' && s.visible) ? (
            <p className="help">Activa la sección Formulario para captar datos antes del chat.</p>
          ) : (
            <p className="help">
              El visitante enviará primero el formulario por correo y luego podrá continuar por WhatsApp.
            </p>
          )}
          {p.form.action === 'redirect' && (
            <p className="help">
              La redirección automática impide elegir el chat. Cambia la acción en Formulario.
            </p>
          )}
        </>
      )}
      {(wa.enabled || p.form.action === 'whatsapp') && (
        <>
          <Text
            label="Número principal"
            type="tel"
            placeholder="+56 9 1234 5678"
            value={wa.number}
            onChange={(number) => update({ number })}
          />
          {!validPhone(wa.number) && <p className="help">Usa el número completo con código de país.</p>}
          <Text
            label="Mensaje principal"
            area
            value={wa.message}
            onChange={(message) => update({ message })}
          />
          <p className="help">
            Puedes usar {'{empresa}'} y {'{pagina}'}. En cada opción, {'{servicio}'} o {'{producto}'}{' '}
            incluirán su nombre. Activa UTM en SEO para usar {'{campaña}'}.
          </p>
        </>
      )}
      {wa.enabled && (
        <>
          {(wa.mode === 'team' || wa.mode === 'menu' || (wa.schedule && wa.afterHours !== 'hide')) && (
            <Text
              label="Saludo en el panel"
              value={wa.greeting}
              onChange={(greeting) => update({ greeting })}
            />
          )}
          {(wa.mode === 'team' || wa.mode === 'menu') && <Contacts wa={wa} update={update} />}
          <details>
            <summary>Apariencia y visibilidad</summary>
            <div className="stack">
              <Text
                label="Texto junto al botón"
                value={wa.label}
                placeholder="¿Te ayudamos?"
                onChange={(label) => update({ label })}
              />
              <Select
                label="Posición"
                value={wa.side}
                options={{ right: 'Derecha', left: 'Izquierda' }}
                onChange={(side) => update({ side })}
              />
              <Select
                label="Dispositivos"
                value={wa.device}
                options={{ all: 'Todos', mobile: 'Solo móviles', desktop: 'Solo escritorio' }}
                onChange={(device) => update({ device })}
              />
              <Range
                label="Tamaño (px)"
                value={wa.size}
                min={40}
                max={78}
                onChange={(size) => update({ size })}
              />
              <Range
                label="Espera (segundos)"
                value={wa.delay}
                min={0}
                max={60}
                onChange={(delay) => update({ delay })}
              />
              {wa.delay > 0 && <p className="help">La espera se aplica en la web publicada.</p>}
              <Toggle label="Animación de pulso" value={wa.pulse} onChange={(pulse) => update({ pulse })} />
            </div>
          </details>
          <Schedule wa={wa} update={update} />
        </>
      )}
    </div>
  )
}

const marketingLabels = {
  ga: ['Google Analytics 4', 'G-XXXXXXXXXX'],
  gtm: ['Google Tag Manager', 'GTM-XXXXXXX'],
  pixel: ['Meta Pixel', '123456789012345'],
  ads: ['Google Ads', 'AW-123456789/etiqueta'],
}

export function SeoPanel({ p, patch }: Props) {
  const { seo } = p
  const update = (next: Partial<Project['seo']>) => patch({ seo: { ...seo, ...next } })
  const tags = marketingSettings(p)
  const hero = p.sections.find((s) => s.kind === 'hero' && s.visible)
  return (
    <div className="stack">
      <Text
        label="URL pública"
        type="url"
        placeholder="https://tuempresa.cl/"
        value={seo.url}
        onChange={(url) => update({ url })}
      />
      {seo.url && !secureUrl(seo.url) ? (
        <p className="help">Introduce una URL completa con HTTPS.</p>
      ) : (
        <p className="help">La URL permite crear el mapa del sitio y el enlace canónico.</p>
      )}
      <Text
        label="Título de la página"
        value={seo.title}
        placeholder={p.company.name}
        onChange={(title) => update({ title })}
      />
      <Text
        area
        label="Descripción"
        value={seo.description}
        placeholder={hero?.text || p.company.name}
        onChange={(description) => update({ description })}
      />
      <Photo
        label="Icono de pestaña"
        max={256}
        value={seo.favicon}
        onChange={(favicon) => update({ favicon })}
      />
      <Photo
        label="Imagen al compartir"
        vector={false}
        value={seo.share}
        onChange={(share) => update({ share })}
      />
      <p className="help">Si dejas las imágenes vacías, se usarán el logotipo y la portada.</p>
      <h3>Campañas</h3>
      <Toggle label="Recoger parámetros UTM" value={seo.utm} onChange={(utm) => update({ utm })} />
      {seo.utm && (
        <p className="help">
          El correo de cada consulta incluirá los datos de campaña que figuren en la URL.
        </p>
      )}
      <details>
        <summary>Analítica y publicidad</summary>
        <div className="stack">
          <p className="help">
            Deja en blanco los servicios que quieras desactivar. Los demás se cargarán solo si el visitante
            acepta las cookies en la web publicada.
          </p>
          {(Object.keys(marketingLabels) as (keyof typeof marketingLabels)[]).map((key) => (
            <div key={key} className="stack">
              <Text
                label={marketingLabels[key][0]}
                placeholder={marketingLabels[key][1]}
                value={seo[key]}
                onChange={(value) => update({ [key]: value.trim() })}
              />
              {seo[key] && !tags[key] && <p className="help">Revisa el formato del identificador.</p>}
            </div>
          ))}
          {seo.ads && (
            <p className="help">
              Incluye /etiqueta tras el ID para medir el envío del formulario como conversión.
            </p>
          )}
          {seo.gtm && (
            <p className="help">Evita configurar una misma etiqueta aquí y dentro de Tag Manager.</p>
          )}
        </div>
      </details>
    </div>
  )
}
