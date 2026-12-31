import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Modal, Select, Text, Toggle } from './controls'
import { cargar, fuente, fuentes, recomendadas, tipos, type Fuente } from './fuentes'

const simple = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const GRUPO = 40

function Fila({
  f,
  activa,
  muestra,
  elegir,
}: {
  f: Fuente
  activa: boolean
  muestra: string
  elegir: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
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
    <button ref={ref} className="fuente" aria-pressed={activa} aria-label={f.nombre} onClick={elegir}>
      <small>
        {f.nombre}
        {!f.negrita && <em>Sin negrita</em>}
      </small>
      <span style={{ fontFamily: f.css }}>{muestra}</span>
    </button>
  )
}

export function SelectorFuente({
  label,
  value,
  onChange,
  muestra,
  textos = false,
}: {
  label: string
  value: string
  onChange: (valor: string) => void
  muestra: string
  /** Para textos corridos conviene partir por las que tienen negrita real. */
  textos?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState('recomendadas')
  const [negrita, setNegrita] = useState(textos)
  const [cuantas, setCuantas] = useState(GRUPO)
  const actual = fuente(value)
  useEffect(() => {
    void cargar(actual)
  }, [value])
  const lista = useMemo(() => {
    const palabra = simple(busca.trim())
    // Al escribir un nombre se busca en toda la biblioteca, no solo en las recomendadas.
    const base = tipo === 'recomendadas' && !palabra ? recomendadas : fuentes
    return base.filter(
      (f) =>
        (!palabra || simple(f.nombre).includes(palabra)) &&
        (!tipos[tipo] || f.tipo === tipo) &&
        (!negrita || f.negrita),
    )
  }, [busca, tipo, negrita])
  useEffect(() => setCuantas(GRUPO), [lista])
  const texto = muestra.trim().slice(0, 40) || 'Diseño y pequeños detalles'
  return (
    <>
      <div className="ctrl">
        {label}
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
        <Modal title={label} close={() => setAbierto(false)}>
          <Text
            label="Buscar por nombre"
            value={busca}
            onChange={setBusca}
            placeholder="Por ejemplo, Playfair"
          />
          <Select
            label="Tipo de letra"
            value={tipo}
            options={{ recomendadas: 'Recomendadas', todas: 'Todas', ...tipos }}
            onChange={setTipo}
          />
          <Toggle label="Solo con negrita real" value={negrita} onChange={setNegrita} />
          <p className="help" role="status">
            {lista.length === 1 ? '1 fuente' : lista.length.toLocaleString('es') + ' fuentes'}
          </p>
          <div className="fuentes">
            {lista.slice(0, cuantas).map((f) => (
              <Fila
                key={f.valor}
                f={f}
                activa={f.valor === value}
                muestra={texto}
                elegir={() => {
                  onChange(f.valor)
                  setAbierto(false)
                }}
              />
            ))}
            {cuantas < lista.length && (
              <button className="secondary" onClick={() => setCuantas(cuantas + GRUPO)}>
                Ver más
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
