import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import { ArrowLeft, ChevronDown, GripVertical, ImagePlus, RotateCcw, X } from 'lucide-react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { resolvePhoto } from './site'
import { readSvg } from './svg'

export function Modal({
  title,
  children,
  close,
  className,
}: {
  title: string
  children: ReactNode
  close: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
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

type Control<T> = { label: string; value: T; onChange: (next: T) => void }
type TextProps = Control<string> & { area?: boolean; placeholder?: string; type?: string; maxLength?: number }
export function Text({ label, value, onChange, area, placeholder, type, maxLength = 4000 }: TextProps) {
  return (
    <label className="ctrl">
      {label}
      {area ? (
        <textarea
          aria-label={label}
          rows={3}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          aria-label={label}
          type={type || 'text'}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  )
}
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: Control<T> & { options: Record<string, string> }) {
  return (
    <label className="ctrl">
      {label}
      <div className="select">
        <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {Object.entries(options).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </div>
    </label>
  )
}
export function Toggle({ label, value, onChange }: Control<boolean>) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
export function Range({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  onReset,
}: Control<number> & {
  min: number
  max: number
  step?: number
  /** Vuelve al valor heredado. Solo se pasa cuando hay uno propio. */
  onReset?: () => void
}) {
  // Un proyecto importado puede traer un valor fuera de la escala: se acerca al límite al moverlo.
  const exact = (v: string) => {
    const n = Number(v.replace(',', '.'))
    if (v.trim() && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
  }
  const [typed, setTyped] = useState<string>()
  return (
    <div className="ctrl">
      <span className="line spread">
        {label}
        <span className="line range-value">
          {onReset && (
            <Icon title={'Usar el valor global: ' + label} onClick={onReset}>
              <RotateCcw />
            </Icon>
          )}
          <input
            className="number"
            inputMode="decimal"
            aria-label={'Valor de ' + label}
            value={typed ?? String(value).replace('.', ',')}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={() => {
              if (typed !== undefined) exact(typed)
              setTyped(undefined)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </span>
      </span>
      <input
        type="range"
        aria-label={label}
        step={step}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
export function Color({ label, value, onChange }: Control<string>) {
  const [hex, setHex] = useState<string>()
  return (
    <div className="line swatch">
      <label className="line">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        {label}
      </label>
      <input
        aria-label={'Hexadecimal de ' + label}
        className="hex"
        spellCheck={false}
        maxLength={7}
        value={hex ?? value.toUpperCase()}
        onChange={(ev) => {
          const next = ev.target.value
          setHex(next)
          if (/^#?[0-9a-f]{6}$/i.test(next)) onChange('#' + next.replace('#', ''))
        }}
        onBlur={() => setHex(undefined)}
      />
    </div>
  )
}
async function picture(file: File, vector: boolean, max: number) {
  // Un SVG se limpia y se guarda como vector. Las fotos se reducen y pasan a WebP.
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    if (!vector) throw Error('Aquí las redes sociales necesitan una foto JPG, PNG o WebP.')
    return readSvg(file)
  }
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 16 * 1024 * 1024)
    throw Error(`Elige ${vector ? 'SVG, ' : ''}JPG, PNG o WebP de hasta 16 MB.`)
  const img = await createImageBitmap(file)
  // Cada uso tiene su tamaño máximo: una tarjeta no necesita los píxeles de una portada.
  const size = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * size))
  canvas.height = Math.max(1, Math.round(img.height * size))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  const data = canvas.toDataURL('image/webp', 0.8)
  if (data.length > 7_000_000 || data === 'data:,')
    throw Error('La imagen es demasiado grande. Reduce sus dimensiones.')
  return data
}
export function Photo({
  label,
  value,
  onChange,
  vector = true,
  max = 1920,
}: Control<string> & { vector?: boolean; max?: number }) {
  const [error, setError] = useState('')
  const latest = useRef(onChange)
  const request = useRef(0)
  useLayoutEffect(() => {
    latest.current = onChange
  })
  // Ignore an older decode if a photo was replaced, removed or its editor was closed.
  useLayoutEffect(
    () => () => {
      request.current++
    },
    [value],
  )
  return (
    <div className="ctrl">
      {label}
      <div className="photo-upload">
        <label>
          {value ? <img src={resolvePhoto(value)} alt="" /> : <ImagePlus size={20} />}{' '}
          {value ? 'Cambiar imagen' : 'Subir imagen'}
          <input
            type="file"
            accept={'image/png,image/webp,image/jpeg' + (vector ? ',image/svg+xml,.svg' : '')}
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              e.target.value = ''
              setError('')
              const id = ++request.current
              try {
                const photo = await picture(file, vector, max)
                if (request.current === id) latest.current(photo)
              } catch (err) {
                if (request.current === id)
                  setError(err instanceof Error ? err.message : 'No se pudo abrir la imagen.')
              }
            }}
          />
        </label>
        {value && (
          <Icon title="Quitar imagen" onClick={() => onChange('')}>
            <X />
          </Icon>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
export function Icon({
  title,
  children,
  className = '',
  ...rest
}: ComponentProps<'button'> & { title: string }) {
  return (
    <button type="button" className={'icon ' + className} title={title} aria-label={title} {...rest}>
      {children}
    </button>
  )
}
function SortRow<T extends { id: string }>({
  item,
  render,
}: {
  item: T
  render: (item: T, handle: ReactNode) => ReactNode
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({ id: item.id })
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        position: 'relative',
        zIndex: isDragging ? 4 : undefined,
        opacity: isDragging ? 0.78 : 1,
      }}
    >
      {render(
        item,
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="drag"
          title="Arrastrar para ordenar"
          aria-label="Mover"
        >
          <GripVertical size={17} />
        </button>,
      )}
    </div>
  )
}
export function SortableList<T extends { id: string }>({
  items,
  onChange,
  render,
}: {
  items: T[]
  onChange: (items: T[]) => void
  render: (item: T, handle: ReactNode) => ReactNode
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id)
          onChange(
            arrayMove(
              items,
              items.findIndex((i) => i.id === active.id),
              items.findIndex((i) => i.id === over.id),
            ),
          )
      }}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        <div className="sort-list">
          {items.map((i) => (
            <SortRow key={i.id} item={i} render={render} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
export function Back({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="back" onClick={onClick}>
      <ArrowLeft size={15} />
      {label}
    </button>
  )
}
