import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { fuentes } from './scripts/vite-fuentes'
export default defineConfig({
  plugins: [react(), fuentes(fileURLToPath(new URL('.', import.meta.url)))],
  base: './',
  server: { strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
})
