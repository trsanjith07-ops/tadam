import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Every page at four widths: no sideways scrolling, no console errors, no problem that axe can find (WCAG 2.2 AA). */
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const open = ['/', '/track', '/track/LATE', '/track/WAY', '/track?by=proof', '/send', '/label/TDM000000001', '/services', '/prices', '/locations', '/locations/GDY', '/help', '/help/when-will-it-arrive', '/about', '/privacy', '/terms', '/accessibility', '/nothing-here', '/staff/login']
const inside = ['/staff', '/staff/parcels', '/staff/parcels/TDM000000001', '/staff/stations', '/staff/stations/GDY', '/staff/stations/merge', '/staff/pipeline', '/staff/pipeline/runs/1', '/staff/pipeline/steps/parcel_promises', '/staff/changes', '/staff/messages', '/staff/settings']

async function look(page: Page, paths: string[]) {
  const problems: string[] = []
  let at = ''
  page.on('console', (m) => { if (m.type() === 'error' && !(at === '/staff/login' && m.text().includes('401'))) problems.push(`${at}: ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`${at}: ${e.message}`))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const x = await (await page.request.get('/api/v1/track/examples')).json()
  for (const path of paths) {
    at = path
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(path.replace('LATE', x.late).replace('WAY', x.on_its_way), { waitUntil: 'networkidle' })
    await expect(page.locator('h1')).toHaveCount(1)
    expect(await page.title(), path).toMatch(/Tadam/)
    for (const width of [1600, 1280, 768, 360]) {
      await page.setViewportSize({ width, height: 800 })
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (over > 0) problems.push(`${path}: ${over} px too wide at ${width}`)
      if (width === 1280 || width === 360) for (const v of (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()).violations) problems.push(`${path} at ${width}: ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`)
    }
  }
  expect(problems).toEqual([])
}

const groups = (paths: string[], size: number) => Array.from({ length: Math.ceil(paths.length / size) }, (_, i) => paths.slice(i * size, (i + 1) * size))
test.describe.configure({ mode: 'parallel' })
for (const part of groups(open, 5)) test(`public pages ${part.join(' ')}`, async ({ page }) => { await look(page, part) })
for (const part of groups(inside, 4)) test(`staff pages ${part.join(' ')}`, async ({ page }) => {
  await page.goto('/staff/login')
  await page.getByLabel('Email').fill('farah@tadam.example')
  await page.getByLabel('Password').fill(env.STAFF_PASSWORD_FARAH!)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await look(page, part)
})

test('menus, panels and the skip link with the keyboard', async ({ page }) => {
  const clean = async () => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  const menu = page.getByRole('navigation').getByRole('button', { name: 'Services' })
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await clean()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await clean()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('on phones the Help button covers no other button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const x = await (await page.request.get('/api/v1/track/examples')).json()
  const covered: string[] = []
  for (const path of open.filter((p) => p !== '/staff/login')) {
    await page.goto(path.replace('LATE', x.late).replace('WAY', x.on_its_way), { waitUntil: 'networkidle' })
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 740 })
      if (!path.startsWith('/label')) await expect(page.getByRole('button', { name: 'Help', exact: true })).toHaveCount(1)
      // Every screenful of the page: does a Help button lie over a button or link that is not its own?
      covered.push(...await page.evaluate(async ([path, width]) => {
        const found: string[] = []
        const helps = [...document.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === 'Help' && b.checkVisibility())
        for (let y = 0; y <= document.documentElement.scrollHeight; y += 370) {
          scrollTo(0, y); await new Promise(requestAnimationFrame)
          for (const help of helps) {
            const h = help.getBoundingClientRect()
            for (const b of document.querySelectorAll<HTMLElement>('main button, main a, footer a, header button, header a')) {
              const r = b.getBoundingClientRect()
              if (b === help || !r.width || !b.checkVisibility() || r.bottom <= h.top || r.top >= h.bottom || r.right <= h.left || r.left >= h.right) continue
              if (help.closest('header') && !b.closest('header')) continue // the page scrolls below the header
              found.push(`${path} at ${width}: ${b.textContent?.trim() || b.getAttribute('aria-label')}`)
            }
          }
        }
        return found
      }, [path, width] as const))
    }
  }
  expect([...new Set(covered)]).toEqual([])
})

test('offline and a missing database say what to do', async ({ page, context }) => {
  await page.goto('/track')
  await context.setOffline(true)
  await expect(page.getByText('You are offline.')).toBeVisible()
  await context.setOffline(false)
  await page.route('**/api/v1/stations', (r) => r.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'We cannot reach our records at the moment. Please try again in a minute.', fields: {} } } }))
  await page.goto('/locations')
  await expect(page.getByRole('alert')).toContainText('We cannot reach our records')
})
