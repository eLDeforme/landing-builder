import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, RotateCcw, Star } from 'lucide-react'
import { Icon, Modal, Select, Text, Toggle } from './controls'
import { cargar, estilos, fuente, fuentes, recomendadas, tipos, type Fuente } from './fuentes'

const simple = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const GRUPO = 40
const FAVORITAS = 'lb-fuentes'
const grupos = { recomendadas: 'Recomendadas', favoritas: 'Favoritas', todas: 'Todas' }

function leerFavoritas(): string[] {
  try {
    const lista = JSON.parse(localStorage.getItem(FAVORITAS) || '[]')
    return Array.isArray(lista) ? lista.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function Fila({
  f,
  activa,
  favorita,
  muestra,
  elegir,
  marcar,
}: {
  f: Fuente
  activa: boolean
  favorita: boolean
  muestra: string
  elegir: () => void
  marcar: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  // Cada fuente se descarga solo cuando su fila aparece en pantalla.
  useEffect(() => {
    const ojo = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return
      ojo.disconnect()
      void cargar(f)
    })
    ojo.observe(ref.current!)
    return () => ojo.disconnect()
  }, [f])
  return (
    <div ref={ref} className="fuente">
      <button className="elegir" aria-pressed={activa} aria-label={f.nombre} onClick={elegir}>
        <small>
          {f.nombre}
          <em>
            {tipos[f.tipo]}
            {!f.negrita && ' · Sin negrita'}
          </em>
        </small>
        <span style={{ fontFamily: f.css }}>{muestra}</span>
      </button>
      <Icon
        title={(favorita ? 'Quitar de favoritas: ' : 'Agregar a favoritas: ') + f.nombre}
        aria-pressed={favorita}
        className={favorita ? 'favorita' : ''}
        onClick={marcar}
      >
        <Star />
      </Icon>
    </div>
  )
}

function Opciones({
  titulo,
  opciones,
  activa,
  alternar,
}: {
  titulo: string
  opciones: Record<string, string>
  activa: (k: string) => boolean
  alternar: (k: string) => void
}) {
  return (
    <div className="chips" role="group" aria-label={titulo}>
      {Object.entries(opciones).map(([k, v]) => (
        <button key={k} type="button" className="chip" aria-pressed={activa(k)} onClick={() => alternar(k)}>
          {v}
        </button>
      ))}
    </div>
  )
}

function Buscador({
  titulo,
  value,
  muestra,
  textos,
  elegir,
  cerrar,
}: {
  titulo: string
  value: string
  muestra: string
  textos: boolean
  elegir: (valor: string) => void
  cerrar: () => void
}) {
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState('recomendadas')
  const [tipo, setTipo] = useState('')
  const [estilo, setEstilo] = useState<string[]>([])
  const [orden, setOrden] = useState('uso')
  const [negrita, setNegrita] = useState(textos)
  const [ejemplo, setEjemplo] = useState(muestra.trim().split('\n')[0].slice(0, 60))
  const [favoritas, setFavoritas] = useState(leerFavoritas)
  const [cuantas, setCuantas] = useState(GRUPO)
  const palabra = simple(busca.trim())
  const lista = useMemo(() => {
    const base =
      grupo === 'favoritas'
        ? fuentes.filter((f) => favoritas.includes(f.valor))
        : grupo === 'recomendadas'
          ? recomendadas
          : fuentes
    const encontradas = base.filter(
      (f) =>
        (!palabra || simple(f.nombre).includes(palabra)) &&
        (!tipo || f.tipo === tipo) &&
        estilo.every((c) => f.estilo.includes(c)) &&
        (!negrita || f.negrita),
    )
    if (grupo === 'recomendadas' && orden === 'uso') return encontradas
    return encontradas.sort((a, b) =>
      orden === 'uso'
        ? a.lugar - b.lugar || a.nombre.localeCompare(b.nombre)
        : a.nombre.localeCompare(b.nombre, 'es'),
    )
  }, [palabra, grupo, tipo, estilo, orden, negrita, favoritas])
  useEffect(() => setCuantas(GRUPO), [palabra, grupo, tipo, estilo, orden, negrita])
  // Quien filtra espera ver toda la biblioteca. Después puede volver a acotar a las recomendadas.
  const ampliar = () => grupo === 'recomendadas' && setGrupo('todas')
  const filtrada = !!(busca || tipo || estilo.length || negrita !== textos || grupo !== 'recomendadas')
  function marcar(valor: string) {
    const nuevas = favoritas.includes(valor) ? favoritas.filter((x) => x !== valor) : [...favoritas, valor]
    setFavoritas(nuevas)
    try {
      localStorage.setItem(FAVORITAS, JSON.stringify(nuevas))
    } catch {
      /* Sin almacenamiento duran mientras esté abierto el buscador. */
    }
  }
  return (
    <Modal title={titulo} close={cerrar} className="buscador">
      <div className="filtros">
        <Text
          label="Buscar por nombre"
          value={busca}
          onChange={(v) => {
            setBusca(v)
            ampliar()
          }}
          placeholder="Por ejemplo, Playfair"
        />
        <Text label="Texto de muestra" value={ejemplo} onChange={setEjemplo} maxLength={60} />
      </div>
      <Opciones titulo="Grupo" opciones={grupos} activa={(k) => k === grupo} alternar={setGrupo} />
      <div className="stack filtro">
        <b>Tipo de letra</b>
        <Opciones
          titulo="Tipo de letra"
          opciones={tipos}
          activa={(k) => k === tipo}
          alternar={(k) => {
            setTipo(k === tipo ? '' : k)
            ampliar()
          }}
        />
      </div>
      <div className="stack filtro">
        <b>Estilo</b>
        <Opciones
          titulo="Estilo"
          opciones={estilos}
          activa={(k) => estilo.includes(k)}
          alternar={(k) => {
            setEstilo(estilo.includes(k) ? estilo.filter((x) => x !== k) : [...estilo, k])
            ampliar()
          }}
        />
      </div>
      <div className="filtros">
        <Select
          label="Ordenar por"
          value={orden}
          options={{ uso: 'Más usadas', nombre: 'Nombre' }}
          onChange={setOrden}
        />
        <Toggle label="Solo con negrita real" value={negrita} onChange={setNegrita} />
      </div>
      <div className="line spread">
        <p className="help" role="status">
          {lista.length === 1 ? '1 fuente' : lista.length.toLocaleString('es') + ' fuentes'}
        </p>
        <button
          className="back"
          disabled={!filtrada}
          onClick={() => {
            setBusca('')
            setGrupo('recomendadas')
            setTipo('')
            setEstilo([])
            setNegrita(textos)
          }}
        >
          Limpiar filtros
        </button>
      </div>
      <div className="fuentes">
        {!lista.length && (
          <p className="help">
            {grupo === 'favoritas' && !favoritas.length
              ? 'Marca la estrella de una fuente para guardarla aquí.'
              : 'Ninguna fuente cumple todos los filtros. Quita alguno.'}
          </p>
        )}
        {lista.slice(0, cuantas).map((f) => (
          <Fila
            key={f.valor}
            f={f}
            activa={f.valor === value}
            favorita={favoritas.includes(f.valor)}
            muestra={ejemplo.trim() || 'Diseño y pequeños detalles'}
            elegir={() => elegir(f.valor)}
            marcar={() => marcar(f.valor)}
          />
        ))}
        {cuantas < lista.length && (
          <button className="secondary" onClick={() => setCuantas(cuantas + GRUPO)}>
            Ver más
          </button>
        )}
      </div>
    </Modal>
  )
}

export function SelectorFuente({
  label,
  value,
  onChange,
  muestra,
  textos = false,
  onReset,
}: {
  label: string
  value: string
  onChange: (valor: string) => void
  muestra: string
  /** Para textos corridos conviene partir por las que tienen negrita real. */
  textos?: boolean
  /** Vuelve a la fuente global. Solo se pasa cuando hay una propia. */
  onReset?: () => void
}) {
  const [abierto, setAbierto] = useState(false)
  const actual = fuente(value)
  useEffect(() => {
    void cargar(actual)
  }, [value])
  return (
    <>
      <div className="ctrl">
        <span className="line spread">
          {label}
          {onReset && (
            <Icon title={'Usar el valor global: ' + label} onClick={onReset}>
              <RotateCcw />
            </Icon>
          )}
        </span>
        <button
          type="button"
          className="fuente-actual"
          aria-label={`${label}: ${actual.nombre}`}
          onClick={() => setAbierto(true)}
        >
          <span style={{ fontFamily: actual.css }}>{actual.nombre}</span>
          <ChevronDown size={15} />
        </button>
        {!actual.disponible && (
          <p className="error">Esta fuente no está en esta versión del editor. Se usará una parecida.</p>
        )}
      </div>
      {abierto && (
        <Buscador
          titulo={label}
          {...{ value, muestra, textos }}
          cerrar={() => setAbierto(false)}
          elegir={(valor) => {
            onChange(valor)
            setAbierto(false)
          }}
        />
      )}
    </>
  )
}
