import { useEffect, useState } from 'react'
import { LocateFixed, Sunrise } from 'lucide-react'
import { usePluginData, writePluginData, readPluginData } from '../planner'
import { RevealProperty } from '../ui'
import type { PlannerPlugin } from './types'

type Place = { name: string; latitude: number; longitude: number }
type Units = 'celsius' | 'fahrenheit'
type Forecast = { fetched: string; key: string; days: Record<string, { code: number; high: number; low: number; rain?: number; sunrise: string; sunset: string }> }

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** WMO weather codes, grouped. */
function describe(code: number): [string, string] {
  if (code === 0) return ['☀️', 'Clear']
  if (code <= 2) return ['🌤️', 'Partly cloudy']
  if (code === 3) return ['☁️', 'Overcast']
  if (code <= 48) return ['🌫️', 'Fog']
  if (code <= 57) return ['🌦️', 'Drizzle']
  if (code <= 67) return ['🌧️', 'Rain']
  if (code <= 77) return ['🌨️', 'Snow']
  if (code <= 82) return ['🌧️', 'Showers']
  if (code <= 86) return ['🌨️', 'Snow showers']
  return ['⛈️', 'Thunderstorms']
}

async function refresh(force = false) {
  const place = readPluginData<Place | null>('weather', 'place', null)
  const units = readPluginData<Units>('weather', 'units', 'celsius')
  if (!place) return
  const key = `${place.latitude},${place.longitude},${units}`
  const cached = readPluginData<Forecast | null>('weather', 'forecast', null)
  if (!force && cached?.key === key && Date.now() - new Date(cached.fetched).getTime() < 3 * 3600_000) return
  const params = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude), timezone: 'auto', forecast_days: '16', temperature_unit: units,
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
  })
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
  if (!response.ok) throw new Error(`The forecast service answered ${response.status}.`)
  const data = await response.json() as { daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: (number | null)[]; sunrise: string[]; sunset: string[] } }
  const days: Forecast['days'] = {}
  data.daily.time.forEach((day, index) => {
    days[day] = {
      code: data.daily.weather_code[index], high: Math.round(data.daily.temperature_2m_max[index]), low: Math.round(data.daily.temperature_2m_min[index]),
      rain: data.daily.precipitation_probability_max?.[index] ?? undefined, sunrise: data.daily.sunrise[index], sunset: data.daily.sunset[index],
    }
  })
  writePluginData<Forecast>('weather', 'forecast', { fetched: new Date().toISOString(), key, days })
}

function WeatherSync() {
  const [place] = usePluginData<Place | null>('weather', 'place', null)
  const [units] = usePluginData<Units>('weather', 'units', 'celsius')
  useEffect(() => {
    void refresh().catch(() => undefined)
    const timer = window.setInterval(() => void refresh().catch(() => undefined), 3600_000)
    return () => window.clearInterval(timer)
  }, [place, units])
  return null
}

function DayWeather({ day }: { day: string }) {
  const [forecast] = usePluginData<Forecast | null>('weather', 'forecast', null)
  const [units] = usePluginData<Units>('weather', 'units', 'celsius')
  const today = forecast?.days[day]
  if (!today) return null
  const [icon, label] = describe(today.code)
  const time = (value: string) => clock.format(new Date(value))
  const unit = units === 'fahrenheit' ? 'F' : 'C'
  return (
    <RevealProperty label="Weather" value={`${label}, ${today.high}°`} trigger={<><span className="reveal-emoji">{icon}</span><span className="reveal-value">{today.high}°</span></>}>
      {() => (
        <dl className="reveal-stats">
          <div><dt>{label}</dt><dd>{today.high}° / {today.low}°{unit}</dd></div>
          {today.rain ? <div><dt>Rain</dt><dd>{today.rain}%</dd></div> : null}
          <div><dt><Sunrise size={13} /> Sun</dt><dd>{time(today.sunrise)} – {time(today.sunset)}</dd></div>
        </dl>
      )}
    </RevealProperty>
  )
}

function WeatherSettings() {
  const [place, setPlace] = usePluginData<Place | null>('weather', 'place', null)
  const [units, setUnits] = usePluginData<Units>('weather', 'units', 'celsius')
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  async function search(event: React.FormEvent) {
    event.preventDefault()
    if (!query.trim()) return
    setMessage('Searching…')
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: query.trim(), count: '1' })}`)
      const data = await response.json() as { results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }[] }
      const match = data.results?.[0]
      if (!match) return setMessage('No place found with that name.')
      setPlace({ name: [match.name, match.admin1, match.country].filter(Boolean).join(', '), latitude: match.latitude, longitude: match.longitude })
      setQuery('')
      setMessage('')
    } catch {
      setMessage('Could not reach the place search.')
    }
  }
  function locate() {
    setMessage('Finding your location…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPlace({ name: 'Current location', latitude: Math.round(position.coords.latitude * 100) / 100, longitude: Math.round(position.coords.longitude * 100) / 100 })
        setMessage('')
      },
      () => setMessage('Location access was denied. Search for a city instead.'),
    )
  }
  return <>
    <p className="field-help">{place ? <>Showing weather for <strong>{place.name}</strong>.</> : 'Choose a place to see its forecast on each day page.'}</p>
    <form className="field-row" onSubmit={search}>
      <label className="field field-wide">City<input value={query} placeholder="Search for a city" onChange={(event) => setQuery(event.target.value)} /></label>
      <button type="submit" className="button button-outline">Search</button>
      <button type="button" className="button button-outline" onClick={locate}><LocateFixed size={14} /> Use my location</button>
    </form>
    <label className="field">Units
      <select value={units} onChange={(event) => setUnits(event.target.value as Units)}>
        <option value="celsius">Celsius</option><option value="fahrenheit">Fahrenheit</option>
      </select>
    </label>
    {message && <p className="field-help" role="status">{message}</p>}
  </>
}

export const weather: PlannerPlugin = {
  id: 'weather',
  name: 'Weather and sunrise',
  emoji: '🌤️',
  category: 'Integrations',
  description: 'See the forecast, chance of rain, and sunrise and sunset on each day for the next two weeks.',
  privacy: 'Sends your city or rounded coordinates to Open-Meteo to fetch the forecast.',
  Background: WeatherSync,
  DayProperty: DayWeather,
  Settings: WeatherSettings,
}
