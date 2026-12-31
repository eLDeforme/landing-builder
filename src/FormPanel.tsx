import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Copy, FileText, Plus, Trash2, Upload } from 'lucide-react'
import { Range, Select, SortableList, Text, Toggle } from './controls'
import { choiceTypes, field, secureUrl, types, uid, type Field, type Patch, type Project } from './model'

const actions = {
  thanks: 'Mostrar agradecimiento',
  download: 'Ofrecer un PDF',
  redirect: 'Redirigir a otra página',
  whatsapp: 'Continuar por WhatsApp',
}
const ellipsis = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const
const isChoice = (f: Field) => choiceTypes.includes(f.type)
const initialValue = (f: Field) => (f.type === 'checkbox' ? 'true' : isChoice(f) ? (f.options[0] ?? '') : '')

function FieldRule({
  f,
  fields,
  update,
}: {
  f: Field
  fields: Field[]
  update: (changes: Partial<Field>) => void
}) {
  const parents = fields.filter((other) => other.id !== f.id && !other.condition && other.type !== 'hidden')
  const source = parents.find((other) => other.id === f.condition?.fieldId)
  if (fields.some((other) => other.condition?.fieldId === f.id)) {
    return <p className="help">Otras preguntas dependen de este campo. Se mostrará siempre.</p>
  }
  if (!parents.length && !f.condition) return null
  const changeValue = (value: string) => {
    if (source) update({ condition: { fieldId: source.id, value: value.slice(0, 4000) } })
  }
  return (
    <>
      <Select
        label="Mostrar según"
        value={f.condition?.fieldId ?? ''}
        options={{
          '': 'Siempre visible',
          ...Object.fromEntries(parents.map((x) => [x.id, x.label || types[x.type]])),
        }}
        onChange={(id) => {
          const parent = parents.find((x) => x.id === id)
          update({ condition: parent ? { fieldId: id, value: initialValue(parent) } : undefined })
        }}
      />
      {source &&
        f.condition &&
        (source.type === 'checkbox' || isChoice(source) ? (
          <Select
            label="Cuando la respuesta sea"
            value={f.condition.value}
            options={
              source.type === 'checkbox'
                ? { true: 'Marcada', false: 'Sin marcar' }
                : Object.fromEntries(source.options.map((opt) => [opt, opt]))
            }
            onChange={changeValue}
          />
        ) : (
          <Text label="Respuesta exacta" value={f.condition.value} onChange={changeValue} />
        ))}
      {f.condition && !source && (
        <button className="secondary" onClick={() => update({ condition: undefined })}>
          Quitar condición inválida
        </button>
      )}
    </>
  )
}

function PdfPicker({ p, patch }: { p: Project; patch: Patch }) {
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState('')
  const current = useRef({ p, patch })
  current.current = { p, patch }
  const active = useRef<FileReader | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const load = (file: File) => {
    if (file.size > 10 * 1024 * 1024)
      return setStatus('El archivo supera los 10 MB. Elige un PDF más pequeño.')
    const reader = new FileReader()
    active.current?.abort()
    active.current = reader
    setStatus('Leyendo PDF…')
    reader.onerror = () => setStatus('No se pudo abrir el archivo.')
    reader.onload = () => {
      const pdf = String(reader.result)
      if (!pdf.startsWith('data:application/pdf;base64,JVBERi0'))
        return setStatus('Elige un archivo PDF válido.')
      const state = current.current
      if (state.p.id !== p.id) return
      state.patch({ form: { ...state.p.form, pdf, pdfName: file.name } })
      setStatus('')
    }
    reader.readAsDataURL(file.slice(0, file.size, 'application/pdf'))
  }
  return (
    <>
      {p.form.pdf && (
        <div className="line">
          <FileText size={16} />
          <span style={{ ...ellipsis, flex: 1 }} title={p.form.pdfName}>
            {p.form.pdfName || 'recurso.pdf'}
          </span>
          <button
            className="icon"
            aria-label="Quitar PDF"
            title="Quitar PDF"
            onClick={() => {
              active.current?.abort()
              setStatus('')
              patch({ form: { ...p.form, pdf: '', pdfName: '' } })
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
      <input
        hidden
        type="file"
        aria-label="Archivo PDF"
        ref={input}
        accept=".pdf,application/pdf"
        onChange={(ev) => {
          const file = ev.currentTarget.files?.[0]
          ev.currentTarget.value = ''
          if (file) load(file)
        }}
      />
      <button className="secondary" onClick={() => input.current?.click()}>
        <Upload size={15} />
        {p.form.pdf ? 'Reemplazar PDF' : 'Seleccionar PDF'}
      </button>
      <p className="help" role="status">
        {status || 'Hasta 10 MB. Tras el envío, el enlace permite una descarga durante 10 minutos.'}
      </p>
    </>
  )
}

export function FormPanel({ p, patch }: { p: Project; patch: Patch }) {
  const [expanded, setExpanded] = useState('')
  const { fields, form } = p
  const updateForm = (change: Partial<Project['form']>) => patch({ form: { ...form, ...change } })
  const add = (newField: Field, index = fields.length) => {
    patch({ fields: [...fields.slice(0, index), newField, ...fields.slice(index)] })
    setExpanded(newField.id)
    requestAnimationFrame(() =>
      document.getElementById('edit-' + newField.id)?.scrollIntoView({ block: 'nearest' }),
    )
  }
  const remove = (id: string) => {
    patch({
      fields: fields
        .filter((f) => f.id !== id)
        .map((f) => (f.condition?.fieldId === id ? { ...f, condition: undefined } : f)),
    })
    setExpanded('')
  }
  function edit(f: Field, changes: Partial<Field>) {
    const updated = { ...f, ...changes }
    patch({
      fields: fields.map((other) => {
        if (other.id === f.id) return updated
        const rule = other.condition
        if (rule?.fieldId !== f.id) return other
        // Keep dependent choices in sync as their names are edited.
        if (changes.type && changes.type !== f.type) {
          if (changes.type === 'hidden') return { ...other, condition: undefined }
          return { ...other, condition: { ...rule, value: initialValue(updated) } }
        }
        if (changes.options && !changes.options.includes(rule.value)) {
          const option = changes.options[f.options.indexOf(rule.value)]
          return { ...other, condition: { ...rule, value: option ?? initialValue(updated) } }
        }
        return other
      }),
    })
  }

  return (
    <>
      <h3>Campos del formulario</h3>
      {!p.sections.some((x) => x.kind === 'form' && x.visible) && (
        <p className="help">Para mostrar estos campos, activa el formulario en Secciones.</p>
      )}
      <SortableList
        items={fields}
        onChange={(fields) => patch({ fields })}
        render={(f, handle) => {
          const open = expanded === f.id
          const update = (change: Partial<Field>) => edit(f, change)
          const name = f.label.trim() || types[f.type]
          return (
            <div className="card stack" id={'edit-' + f.id}>
              <div className="line">
                {handle}
                <button
                  onClick={() => setExpanded(open ? '' : f.id)}
                  aria-expanded={open}
                  title={name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flex: 1,
                    minWidth: 0,
                    gap: 6,
                    padding: 0,
                    background: 'none',
                    border: 0,
                    color: 'inherit',
                    font: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ ...ellipsis, flex: 1 }}>
                    <strong>
                      {name}
                      {f.required && ' *'}
                    </strong>
                    <span className="help" style={{ display: 'block', margin: 0 }}>
                      {types[f.type]}
                      {f.condition ? ' · Condicional' : ''}
                    </span>
                  </span>
                  {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              </div>
              {open && (
                <>
                  <Text
                    label="Etiqueta"
                    maxLength={140}
                    value={f.label}
                    onChange={(label) => update({ label })}
                  />
                  <Select
                    label="Tipo de campo"
                    options={types}
                    value={f.type}
                    onChange={(type) =>
                      update({
                        type,
                        label: f.label === types[f.type] ? types[type] : f.label,
                        maxLength: type === 'textarea' ? 2000 : 180,
                        required: type === 'hidden' ? false : f.required,
                        condition: type === 'hidden' ? undefined : f.condition,
                        placeholder: type === 'hidden' || f.type === 'hidden' ? '' : f.placeholder,
                      })
                    }
                  />
                  {!['checkbox', 'radio', 'multiselect', 'date', 'time'].includes(f.type) && (
                    <Text
                      label={f.type === 'hidden' ? 'Valor fijo' : 'Texto de ejemplo'}
                      value={f.placeholder}
                      onChange={(v) => update({ placeholder: v.slice(0, 4000) })}
                    />
                  )}
                  {isChoice(f) && (
                    <Text
                      area
                      label="Opciones, una por línea"
                      value={f.options.join('\n')}
                      onChange={(v) =>
                        update({
                          options: v
                            .split('\n')
                            .slice(0, 60)
                            .map((o) => o.slice(0, 4000)),
                        })
                      }
                    />
                  )}
                  {['text', 'textarea', 'email', 'tel', 'hidden'].includes(f.type) && (
                    <Range
                      label="Máximo de caracteres"
                      min={1}
                      max={4000}
                      value={f.maxLength}
                      onChange={(maxLength) => update({ maxLength })}
                    />
                  )}
                  {f.type !== 'hidden' && (
                    <>
                      <Toggle
                        label="Obligatorio"
                        value={f.required}
                        onChange={(required) => update({ required })}
                      />
                      <Toggle label="Media fila" value={f.half} onChange={(half) => update({ half })} />
                      <FieldRule f={f} fields={fields} update={update} />
                    </>
                  )}
                  <div className="line">
                    <button
                      className="secondary"
                      disabled={fields.length >= 40}
                      onClick={() =>
                        add(
                          {
                            ...f,
                            id: uid(),
                            label: (name + ' (copia)').slice(0, 140),
                          },
                          fields.indexOf(f) + 1,
                        )
                      }
                    >
                      <Copy size={14} /> Duplicar
                    </button>
                    <button
                      className="icon"
                      aria-label={'Eliminar ' + name}
                      title="Eliminar campo"
                      onClick={() => remove(f.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              )}
            </div>
          )
        }}
      />
      <button className="secondary" disabled={fields.length >= 40} onClick={() => add(field('text'))}>
        <Plus size={16} />
        {fields.length >= 40 ? 'Máximo de 40 campos' : 'Agregar campo'}
      </button>
      <h3>Correo del negocio</h3>
      <Text
        label="Asunto del mensaje"
        maxLength={150}
        value={form.subject}
        onChange={(subject) => updateForm({ subject })}
      />
      <p className="help">
        Configura el buzón SMTP y el destinatario en el hosting. El primer correo del visitante será la
        dirección de respuesta.
      </p>
      <h3>Después del envío</h3>
      <Select
        label="Acción"
        options={actions}
        value={form.action}
        onChange={(action) => updateForm({ action })}
      />
      {form.action === 'download' && <PdfPicker key={p.id} p={p} patch={patch} />}
      {form.action === 'redirect' && (
        <>
          <Text
            label="URL de destino"
            value={form.url}
            placeholder="https://ejemplo.cl/gracias"
            onChange={(url) => updateForm({ url: url.slice(0, 4000) })}
          />
          {!secureUrl(form.url) && <p className="help">Usa una dirección segura que empiece por https://.</p>}
        </>
      )}
      {form.action === 'whatsapp' && (
        <p className="help">
          El visitante podrá abrir el chat con el número y el mensaje definidos en WhatsApp.
        </p>
      )}
      {form.action !== 'redirect' && (
        <Text
          area
          label="Mensaje de agradecimiento"
          value={form.thanks}
          onChange={(thanks) => updateForm({ thanks: thanks.slice(0, 4000) })}
        />
      )}
    </>
  )
}
