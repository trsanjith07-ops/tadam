import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'

/** The whole story of the plan (section 10, test 3), in one order, on one database. */
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))

async function logIn(browser: Browser, name: 'meera' | 'arun'): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/staff/login')
  await page.getByLabel('Email').fill(`${name}@tadam.example`)
  await page.getByLabel('Password').fill(env[`STAFF_PASSWORD_${name.toUpperCase()}`]!)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  return page
}
const lastPercent = async (page: Page) => {
  const d = await (await page.request.get('/api/v1/company')).json()
  return d.last_day as { day: string; on_time_pct: number }
}
async function runFinishes(page: Page) {
  await expect(page).toHaveURL(/pipeline\/runs\/\d+/)
  await expect(page.getByRole('heading', { name: 'Published' })).toBeVisible({ timeout: 30_000 })
}
async function closeDay(page: Page) {
  await page.getByRole('link', { name: 'Close the day' }).click()
  await page.getByRole('button', { name: 'Close the day' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close the day' }).click()
  await runFinishes(page)
}
async function runNow(page: Page) {
  await page.goto('/staff/pipeline')
  await page.getByRole('button', { name: 'Run now' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Run now' }).click()
  await runFinishes(page)
}

test('book, label, two days, delivered; then merge, deploy, fall and recover', async ({ page, browser }) => {
  test.setTimeout(150_000)
  let number = ''
  await test.step('book a parcel to Guindy', async () => {
    await page.goto('/send?from=OKH&to=GDY')
    await page.getByLabel('Weight in kg').fill('2.3')
    await page.getByLabel('Contents').selectOption('Gifts')
    await page.getByRole('button', { name: 'See services' }).click()
    await page.getByRole('radio', { name: /^Day/ }).check()
    await page.getByRole('button', { name: 'Enter details' }).click()
    for (const [i, [name, phone, address]] of [['Asha Rao', '90000 11111', 'Okhla, Delhi'], ['Ravi Das', '9000022222', 'Guindy, Chennai']].entries()) {
      await page.getByLabel('Name').nth(i).fill(name!); await page.getByLabel('Mobile number').nth(i).fill(phone!); await page.getByLabel('Address').nth(i).fill(address!)
    }
    await page.getByRole('button', { name: 'Check booking' }).click()
    await expect(page.getByText('₹216')).toBeVisible()
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Book parcel' }).click()
    await expect(page.getByRole('heading', { name: 'Your parcel is booked' })).toBeVisible()
    number = (await page.getByText(/^TDM\d{9}$/).first().innerText()).trim()
  })
  await test.step('open its label', async () => {
    await page.getByRole('button', { name: 'Print label' }).click()
    await expect(page.getByRole('article', { name: `Label for ${number}` })).toContainText('Ravi Das')
    await expect(page.getByRole('img', { name: `Barcode of ${number}` })).toBeVisible()
  })
  const meera = await logIn(browser, 'meera')
  await test.step('two closed days deliver it', async () => {
    await closeDay(meera)
    await page.goto(`/track/${number}`)
    await expect(page.getByText('On its way').first()).toBeVisible()
    await closeDay(meera)
    await page.reload()
    await expect(page.getByRole('main')).toContainText('Delivered')
    await expect(page.getByRole('main')).not.toContainText('Ravi Das')
  })
  await test.step('merge Guindy and Velachery', async () => {
    await meera.goto('/staff/stations/merge')
    await meera.getByLabel('First station').selectOption('GDY')
    await meera.getByLabel('Second station').selectOption('VLC')
    await expect(meera.getByText('What will change')).toBeVisible()
    await meera.getByLabel('Name').fill('Guindy Velachery')
    await meera.getByLabel('Code').fill('gvy')
    await meera.getByRole('button', { name: 'Merge stations' }).click()
    await meera.getByLabel('Type GVY to confirm').fill('GVY')
    await meera.getByRole('dialog').getByRole('button', { name: 'Merge stations' }).click()
    await expect(meera.getByRole('heading', { name: 'The stations are merged' })).toBeVisible()
    await closeDay(meera)
  })
  const normal = await lastPercent(page)
  expect(normal.on_time_pct).toBeGreaterThanOrEqual(94)
  const arun = await logIn(browser, 'arun')
  await expect(arun.getByText('On-time delivery is lower than usual')).toHaveCount(0)
  // A Day parcel of the merged station that arrived after 10:30 and before 14:00.
  const rows = (await (await meera.request.get(`/api/v1/staff/parcels?station=GVY&service=DAY&date_from=${normal.day}&date_to=${normal.day}&status=delivered`)).json()).rows as { tracking_no: string; dest: string; result: string }[]
  let example = ''
  for (const r of rows.filter((x) => x.dest === 'GVY' && x.result === 'on time')) {
    const p = await (await meera.request.get(`/api/v1/staff/parcels/${r.tracking_no}`)).json()
    if (new Date(p.result.delivered_at) > new Date(`${normal.day}T10:30:00+05:30`)) { example = r.tracking_no; break }
  }
  expect(example).not.toBe('')
  const result = async () => (await (await page.request.get(`/api/v1/track/${example}`)).json()).result.on_time as boolean
  expect(await result()).toBe(true)
  await test.step('deploy the draft and run: the number falls', async () => {
    await arun.goto('/staff/pipeline/steps/parcel_promises')
    await arun.getByRole('button', { name: 'Open draft' }).click()
    await expect(arun.getByRole('button', { name: 'Deploy', exact: true })).toBeDisabled()
    await arun.getByRole('button', { name: 'Check', exact: true }).click()
    await expect(arun.getByText('It runs, and the columns are the same as now.')).toBeVisible()
    await arun.getByRole('button', { name: 'Deploy', exact: true }).click()
    await arun.getByRole('dialog').getByRole('button', { name: 'Deploy' }).click()
    await expect(arun.getByRole('heading', { name: 'Current SQL, version 2' })).toBeVisible()
    expect((await lastPercent(page)).on_time_pct).toBe(normal.on_time_pct) // nothing changes before the run
    await runNow(arun)
    const low = await lastPercent(page)
    expect(low.on_time_pct).toBeGreaterThanOrEqual(83)
    expect(low.on_time_pct).toBeLessThanOrEqual(91)
    await arun.goto('/staff')
    await expect(arun.getByText('On-time delivery is lower than usual')).toBeVisible()
    await expect(arun.getByText('Every pipeline step finished.')).toBeVisible()
    await arun.screenshot({ path: '../.local/shots/s-low-1280.png', fullPage: true })
    expect(await result()).toBe(false)
    await page.goto(`/track/${example}`)
    await expect(page.getByRole('main')).toContainText(/late/i)
  })
  await test.step('deploy the earlier version and run: it recovers', async () => {
    await arun.goto('/staff/pipeline/steps/parcel_promises')
    await arun.getByRole('button', { name: 'Deploy again' }).click()
    await arun.getByRole('dialog').getByRole('button', { name: 'Deploy' }).click()
    await expect(arun.getByRole('heading', { name: 'Current SQL, version 3' })).toBeVisible()
    await runNow(arun)
    expect((await lastPercent(page)).on_time_pct).toBe(normal.on_time_pct)
    expect(await result()).toBe(true)
    await arun.goto('/staff')
    await expect(arun.getByText('On-time delivery is lower than usual')).toHaveCount(0)
  })
  await test.step('a promised time is changed on the station page', async () => {
    await meera.goto('/staff/stations/KUK')
    for (const [value, before] of [['15:00', '14:00'], ['14:00', '15:00']] as const) {
      await expect(meera.getByLabel('Day, promised by')).toHaveValue(before)
      await meera.getByLabel('Day, promised by').fill(value)
      await meera.getByRole('button', { name: 'Save changes' }).click()
      await meera.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click()
      await expect(meera.getByRole('dialog')).toHaveCount(0)
      await meera.reload()
      await expect(meera.getByLabel('Day, promised by')).toHaveValue(value)
    }
  })
  await test.step('the change log has every step', async () => {
    await arun.goto('/staff/changes')
    for (const text of ['Merged Guindy (GDY) and Velachery (VLC)', 'Simplify the promise lookup (version 2)', 'Back to version 1 (version 3)']) await expect(arun.getByText(text)).toBeVisible()
  })
})
