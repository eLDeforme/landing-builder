import { strToU8, zipSync } from 'fflate'
import { get, setMany, entries, del, delMany, keys } from 'idb-keyval'
import { project, projectSchema, slug, uid, type Project } from './model'

const key = (id: string) => 'lb/' + id
const active = 'lb-current'
export type RecordInfo = { name: string; id: string; time: number }
export async function firstProject() {
  const id = await get<string>(active)
  return id ? await loadProject(id) : project()
}
export const loadProject = async (id: string) => projectSchema.parse(await get(key(id)))
export async function persist(p: Project) {
  const info: RecordInfo = { name: p.name, id: p.id, time: Date.now() }
  await setMany([
    [key(p.id), p],
    [active, p.id],
    ['info/' + p.id, info],
  ])
}
export async function recent() {
  return (await entries<string, RecordInfo>())
    .filter(([k]) => k.startsWith('info/'))
    .map(([, v]) => v)
    .sort((a, b) => b.time - a.time)
}
export async function removeProject(id: string) {
  await del(key(id))
  await del('info/' + id)
}
/** Vacía este navegador. Solo toca las claves del editor y de su complemento premium. */
export async function removeAll() {
  const own = (await keys<string>()).filter((k) => k === active || /^(lb|info|premium)\//.test(k))
  await delMany(own)
}
/** Un ZIP con un .landing por proyecto, para guardarlos antes de borrar todo. */
export async function backupAll() {
  const files: Record<string, Uint8Array> = {}
  const list = await recent()
  for (const [i, info] of list.entries()) {
    const text = await serializeProject(await loadProject(info.id)).text()
    // El número evita que dos proyectos con el mismo nombre se reemplacen.
    files[`${i + 1}-${slug(info.name)}.landing`] = strToU8(text)
  }
  return new Blob([Uint8Array.from(zipSync(files, { level: 5 }))], { type: 'application/zip' })
}
export async function readProject(file: File) {
  if (file.size > 70 * 1024 * 1024) throw Error('El archivo supera los 70 MB.')
  try {
    const data = projectSchema.parse(JSON.parse(await file.text()))
    return { ...data, id: uid() }
  } catch {
    throw Error('Archivo no válido. Elige un proyecto .landing creado con esta versión.')
  }
}
export function serializeProject(p: Project) {
  const blob = new Blob([JSON.stringify(projectSchema.parse(p))], { type: 'application/json' })
  if (blob.size > 70 * 1024 * 1024)
    throw Error('El proyecto supera los 70 MB. Reduce el peso de los recursos.')
  return blob
}
