import { useEffect, useState } from 'react'

export function useLocalData<T>(key: string, fallback: T) {
  const [initial] = useState(() => {
    try {
      const stored = localStorage.getItem(key)
      return { data: stored ? JSON.parse(stored) as T : fallback, error: '' }
    } catch {
      return { data: fallback, error: 'Saved data could not be read. Changes will stay in this session.' }
    }
  })
  const [data, setData] = useState(initial.data)
  const [error, setError] = useState(initial.error)

  useEffect(() => {
    if (initial.error) return
    try {
      localStorage.setItem(key, JSON.stringify(data))
      setError('')
    } catch {
      setError('Browser storage is unavailable or full. Changes may be lost when you close this page.')
    }
  }, [data, initial.error, key])

  return [data, setData, error] as const
}
