export type Place = { city: string; country: string; code: string; timeZone: string }

async function lookup(): Promise<Place | undefined> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch('https://get.geojs.io/v1/ip/geo.json', {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
    if (!response.ok) return
    const { city, country, country_code: code, timezone: timeZone } = await response.json()
    if (![city, country, timeZone].every((s) => typeof s === 'string' && s.trim() && s !== 'Unknown')) return
    // Reject invalid zones and fixed offsets before starting the clock.
    if (!timeZone.includes('/') && timeZone !== 'UTC') return
    new Intl.DateTimeFormat('en-US', { timeZone })
    return {
      city,
      country,
      code: typeof code === 'string' && /^[A-Z]{2}$/.test(code) ? code : country,
      timeZone,
    }
  } catch {
    // Offline, blocked, timed out or malformed. Keep the device clock.
    return
  } finally {
    window.clearTimeout(timeout)
  }
}

// Share only the display fields across client-side navigations. A reload
// checks the current network again, including changes to a VPN exit.
let pending: ReturnType<typeof lookup> | undefined
export function visitorPlace() {
  return (pending ??= lookup())
}
