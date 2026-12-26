import { afterEach, expect, test, vi } from 'vitest'
import { articles, fillTimes, searchArticles } from '../content/help'
import { api, ApiError } from './api'
import { count, inDays, kilos, longDate, readNumbers, rupees, shortDate, timeOf } from './format'
import { diffLines, percent, seconds, stepName } from './staff'

afterEach(() => vi.unstubAllGlobals())

test('dates and times are always Indian, wherever the visitor is', () => {
  expect(longDate('2027-01-04')).toBe('4 January 2027')
  expect(timeOf('2027-01-04T16:30:00Z')).toBe('22:00')
  expect(shortDate('2027-01-04T20:00:00Z')).toBe('Tue 5 Jan')
})
test('money, weight and counts', () => {
  expect([rupees(21600), rupees(5950), rupees(0), kilos(2300), kilos(500), count(123456), inDays(1), inDays(3)]).toEqual(['₹216', '₹59.50', '₹0', '2.3 kg', '0.5 kg', '1,23,456', 'Next day', 'In 3 days'])
})
test('tracking numbers from pasted text, without doubles', () => {
  expect(readNumbers('tdm 000-000 001, TDM000000002\nTDM000000001;;')).toEqual(['TDM000000001', 'TDM000000002'])
})
test('the difference between two texts', () => {
  expect(diffLines('a\nb\nc', 'a\nx\nc\nd')).toEqual([{ kind: ' ', text: 'a' }, { kind: '-', text: 'b' }, { kind: '+', text: 'x' }, { kind: ' ', text: 'c' }, { kind: '+', text: 'd' }])
  expect(diffLines('a\nb', 'a\nb').every((l) => l.kind === ' ')).toBe(true)
})
test('texts of the staff area', () => {
  expect([percent(96), seconds(850), seconds(3750), seconds(null), stepName('daily_on_time')]).toEqual(['96.0%', '850 ms', '3.8 s', '', 'Daily on time'])
})
test('help search finds articles, and the promised times are the real ones', () => {
  expect(searchArticles('label').length).toBeGreaterThan(0)
  expect(searchArticles('zzzz')).toEqual([])
  expect(new Set(articles.map((a) => a.slug)).size).toBe(articles.length)
  expect(fillTimes('{times}', [{ name: 'Day', days: 1, promised_time: '14:00' }])).toBe('Day arrives the next day by 14:00.')
})
test('an error of the server keeps its message and fields, and no answer is explained', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { code: 'invalid_input', message: 'Please check.', fields: { weight_g: 'Too heavy' } } }), { status: 422 }))
  const e = await api.quote('GDY', 'OKH', 99999).catch((x: unknown) => x)
  expect(e).toBeInstanceOf(ApiError)
  expect((e as ApiError).fields).toEqual({ weight_g: 'Too heavy' })
  vi.stubGlobal('fetch', async () => { throw new TypeError('no network') })
  await expect(api.company()).rejects.toMatchObject({ code: 'offline' })
})
