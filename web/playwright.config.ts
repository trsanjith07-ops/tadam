import { existsSync } from 'node:fs'
import { delimiter, resolve } from 'node:path'
import { defineConfig } from '@playwright/test'

const root = resolve(import.meta.dirname, '..')
const python = process.env.TADAM_PYTHON ?? (existsSync(`${root}/.venv/Scripts/python.exe`) ? `${root}/.venv/Scripts/python.exe` : `${root}/.venv/bin/python`)
const localPg = `${root}/.local/pg/package/native/bin` // only on computers without Docker, see the README
const env: Record<string, string> = existsSync(localPg) ? { PATH: `${localPg}${delimiter}${process.env.PATH}`, PSYCOPG_IMPL: 'python' } : {}

export default defineConfig({
  testDir: 'e2e',
  workers: 4,
  timeout: 90_000,
  outputDir: '../.local/e2e',
  use: { baseURL: 'http://127.0.0.1:8031', trace: 'retain-on-failure', timezoneId: 'America/New_York' }, // a visitor far away must still see Indian times
  webServer: { command: `"${python}" -m tests.e2e_server`, cwd: root, env, url: 'http://127.0.0.1:8031/api/v1/health', timeout: 90_000, reuseExistingServer: Boolean(process.env.KEEP_SERVER) },
})
