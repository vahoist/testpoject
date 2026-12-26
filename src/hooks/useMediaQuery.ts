import { useEffect, useState } from 'react'

/** Same condition as the small-screen block in styles.css. */
export const MOBILE_QUERY = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)'

export function matchesQuery(query: string): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(query).matches
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => matchesQuery(query))
  useEffect(() => {
    const update = () => setMatches(matchesQuery(query))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [query])
  return matches
}
