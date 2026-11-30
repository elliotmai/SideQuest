// "YYYY-MM-DD" keys as people say them: "Sat 29 Nov", "Sat 29 – Sun 30 Nov",
// with the year only when it isn't this one.
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' })
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short' })

function parse(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function withMonth(date, thisYear) {
  const year = date.getFullYear() !== thisYear ? ` ${date.getFullYear()}` : ''
  return `${DAY.format(date)} ${MONTH.format(date)}${year}`
}

export function formatPlayedDates(keys = []) {
  const sorted = [...keys].filter(Boolean).sort()
  if (sorted.length === 0) return ''
  const thisYear = new Date().getFullYear()
  const first = parse(sorted[0])
  const last = parse(sorted[sorted.length - 1])
  if (sorted.length === 1) return withMonth(first, thisYear)
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()
  const start = sameMonth ? DAY.format(first) : withMonth(first, thisYear)
  const days = sorted.length > 2 ? ` (${sorted.length} days)` : ''
  return `${start} – ${withMonth(last, thisYear)}${days}`
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
