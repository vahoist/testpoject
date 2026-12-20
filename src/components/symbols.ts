import type { TargetObservation } from '../types'

type Category = NonNullable<TargetObservation['category']>

/** One symbol mapping shared by map markers, the legend, and the table (letters avoid relying on colour alone). */
export const CATEGORY_SYMBOLS: Record<Category, { letter: string; name: string }> = {
  drone: { letter: 'D', name: 'Drone' },
  missile: { letter: 'M', name: 'Missile' },
  bomb: { letter: 'B', name: 'Aerial bomb' },
  unknown: { letter: '?', name: 'Unclassified' }
}
