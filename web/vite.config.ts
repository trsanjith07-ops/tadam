import { copyFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** Puts the Swagger UI files beside our own, so the API documentation needs no CDN. */
const apiDocs = (): Plugin => ({
  name: 'api-docs',
  apply: 'build',
  closeBundle() {
    const from = dirname(createRequire(import.meta.url).resolve('swagger-ui-dist/package.json'))
    for (const f of ['swagger-ui.css', 'swagger-ui-bundle.js']) copyFileSync(`${from}/${f}`, `dist/api-docs/${f}`)
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), apiDocs()],
  build: { assetsInlineLimit: 0 }, // the Content-Security-Policy allows fonts from our own address only
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': { target: 'http://127.0.0.1:8030', changeOrigin: true } } },
})
