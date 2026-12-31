declare const __BASE_FUENTES__: string
declare module 'virtual:fuentes-locales' {
  /** Archivos incrustados en las versiones sin servidor. En la web es null. */
  const datos: Record<string, string> | null
  export default datos
}
