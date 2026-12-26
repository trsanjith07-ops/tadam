const zone = 'Asia/Kolkata'
const make = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...o })
const long = make({ day: 'numeric', month: 'long', year: 'numeric' })
const weekday = make({ weekday: 'long', day: 'numeric', month: 'long' })
const short = make({ weekday: 'short', day: 'numeric', month: 'short' })
const clock = make({ hour: '2-digit', minute: '2-digit', hour12: false })
// A plain date such as 2027-01-05 is read as noon in India, so it never moves to another day.
const read = (v: string) => new Date(v.length === 10 ? `${v}T12:00:00+05:30` : v)

export const longDate = (v: string) => long.format(read(v))
export const weekdayDate = (v: string) => weekday.format(read(v)).replace(',', '')
export const shortDate = (v: string) => short.format(read(v)).replace(',', '')
export const timeOf = (v: string) => clock.format(read(v))
export const count = (n: number) => n.toLocaleString('en-IN')
export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
export const kilos = (g: number) => `${(g / 1000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`
export const inDays = (d: number) => (d === 1 ? 'Next day' : `In ${d} days`)

/** Splits what a person typed or pasted into tracking numbers. */
export const readNumbers = (text: string) => [...new Set(text.split(/[\n,;]+/).map((n) => n.replace(/[\s-]/g, '').toUpperCase()).filter(Boolean))]
export const dayAndTime = (v: string) => `${shortDate(v)}, ${timeOf(v)}`
