import { useEffect, useState } from 'react'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode, blocked site data); the setting just won't persist.
  }
}

export function readStoredNumber(raw: string | null, fallback: number, minimum: number, maximum: number): number {
  if (raw === null || raw.trim() === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value >= minimum && value <= maximum ? value : fallback
}

export function usePersistentNumber(key: string, fallback: number, minimum: number, maximum: number) {
  const [value, setValue] = useState(() => readStoredNumber(read(key), fallback, minimum, maximum))
  useEffect(() => write(key, String(value)), [key, value])
  return [value, setValue] as const
}

/** A boolean whose default can change (e.g. by screen size): only an explicit choice is stored. */
export function usePersistentChoice(key: string, fallback: boolean) {
  const [choice, setChoice] = useState(() => read(key))
  const choose = (value: boolean) => {
    setChoice(String(value))
    write(key, String(value))
  }
  return [choice === null ? fallback : choice === 'true', choose] as const
}

export function usePersistentBoolean(key: string, fallback: boolean) {
  const [value, setValue] = useState(() => {
    const raw = read(key)
    return raw === null ? fallback : raw === 'true'
  })
  useEffect(() => write(key, String(value)), [key, value])
  return [value, setValue] as const
}
