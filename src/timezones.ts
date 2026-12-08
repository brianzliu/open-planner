/** Time-zone helpers built on Intl, so events can be edited in a zone other than this browser's. */

export const LOCAL_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

const partsCache = new Map<string, Intl.DateTimeFormat>()
function formatter(zone: string) {
  let format = partsCache.get(zone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    partsCache.set(zone, format)
  }
  return format
}

/** Minutes the zone is ahead of UTC at that instant. */
export function zoneOffset(zone: string, at: Date): number {
  const parts = Object.fromEntries(formatter(zone).formatToParts(at).map((part) => [part.type, part.value]))
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second)
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000)
}

/** The day and minute of the day a clock in `zone` shows at that instant. */
export function wallClock(instant: Date, zone: string) {
  const shifted = new Date(instant.getTime() + zoneOffset(zone, instant) * 60000)
  const day = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
  return { day, minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() }
}

/** The instant a clock in `zone` reads `minute` minutes into `day`. Minutes past 1440 roll into later days. */
export function fromWallClock(day: string, minute: number, zone: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  const guess = Date.UTC(year, month - 1, date, 0, minute)
  let instant = guess - zoneOffset(zone, new Date(guess)) * 60000
  instant = guess - zoneOffset(zone, new Date(instant)) * 60000
  return new Date(instant)
}

export function zoneLabel(zone: string, at = new Date()) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(at).find((part) => part.type === 'timeZoneName')?.value ?? 'GMT'
  return { offset: name.replace('-', '−'), city: zone.split('/').pop()!.replace(/_/g, ' ') }
}

export function allZones(): string[] {
  const zones = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  return zones.includes(LOCAL_ZONE) ? zones : [LOCAL_ZONE, ...zones]
}
