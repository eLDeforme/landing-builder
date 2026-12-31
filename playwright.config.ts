import { defineConfig } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
export function editorConfig(portable: boolean) {
  const baseURL = portable
    ? pathToFileURL(resolve('entrega/Landing-Builder.html')).href
    : 'http://127.0.0.1:5173/'
  return defineConfig({
    outputDir: portable ? 'test-results/portable' : 'test-results/web',
    fullyParallel: true,
    testDir: 'tests',
    testMatch: '*.spec.ts',
    use: { actionTimeout: 5000, baseURL, viewport: { width: 1440, height: 900 }, acceptDownloads: true },
    expect: { timeout: 5000 },
    timeout: 30000,
    workers: 2,
    reporter: 'list',
    webServer: portable
      ? undefined
      : { command: 'npm run dev -- --host 127.0.0.1 --port 5173', url: baseURL, reuseExistingServer: true },
  })
}
export default editorConfig(process.env.LB_PORTABLE === '1')
