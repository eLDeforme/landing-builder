import { isTauri } from '@tauri-apps/api/core'

// El nombre propuesto puede proceder de un proyecto importado. Nunca es una ruta.
function suggestedName(name: string) {
  const match = /\.(landing|zip|txt)$/i.exec(name)
  if (!match) throw new Error('Formato de descarga desconocido.')
  const extension = match[1].toLowerCase()
  const base = name
    .slice(0, match.index)
    .normalize()
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, '-')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i, '_$1')
  const stem = Array.from(base).slice(0, 60).join('') || 'landing'
  return { extension, fileName: stem + '.' + extension }
}

/** Devuelve false si el usuario cancela el diálogo nativo. */
export async function saveFile(blob: Blob, name: string): Promise<boolean> {
  const { extension, fileName } = suggestedName(name)
  if (isTauri()) {
    const [{ save }, { writeFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ])
    const path = await save({
      title: extension === 'zip' ? 'Exportar sitio' : 'Guardar archivo',
      defaultPath: fileName,
      filters: [{ name: 'Landing Builder', extensions: [extension] }],
    })
    if (!path) return false
    // El diálogo habilita únicamente la ruta seleccionada en el plugin de archivos.
    if (!path.toLowerCase().endsWith('.' + extension)) {
      throw new Error('Guarda el archivo con la extensión .' + extension)
    }
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()), { mode: 0o600 })
    return true
  }

  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = fileName
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
  return true
}
