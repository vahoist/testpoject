import type { AirObjectStatus, TargetObservation } from '../types'
import { ageClass, type AgeClass } from '../lib/freshness'

type Category = NonNullable<TargetObservation['category']>

/** One symbol mapping shared by map markers, the legend, and the table (letters avoid relying on colour alone). */
export const CATEGORY_SYMBOLS: Record<Category, { letter: string; name: string }> = {
  drone: { letter: 'D', name: 'Drone' },
  missile: { letter: 'M', name: 'Missile' },
  bomb: { letter: 'B', name: 'Aerial bomb' },
  unknown: { letter: '?', name: 'Unclassified' }
}

export const STATUS_LABELS: Record<AirObjectStatus, string> = {
  active: 'Active',
  eliminated: 'Shot down',
  lost: 'Lost',
  hit_target: 'Hit target'
}

/** Glyphs for non-active objects; active objects show their category letter. */
const STATUS_GLYPHS: Record<Exclude<AirObjectStatus, 'active'>, string> = {
  eliminated: '✕',
  lost: '?',
  hit_target: '✷'
}

/** Colour tone: report age for active objects, status grey otherwise. */
export type AirTone = AgeClass | Exclude<AirObjectStatus, 'active'>

export const TONE_LABELS: Record<AirTone, string> = {
  fresh: 'Last report under 5 min ago',
  recent: 'Last report 5–15 min ago',
  old: 'Last report 15–60 min ago',
  eliminated: 'Shot down',
  lost: 'Lost (disappeared from tracking)',
  hit_target: 'Hit target'
}

export interface AirAppearance {
  tone: AirTone
  /** Fixed glyph, never source text (safe to put into marker HTML). */
  glyph: string
  status: AirObjectStatus
  statusLabel: string
}

export function airAppearance(object: TargetObservation, now = Date.now()): AirAppearance {
  const status = object.status ?? 'active'
  if (status === 'active') {
    return { tone: ageClass(object.observedAt, now), glyph: CATEGORY_SYMBOLS[object.category ?? 'unknown'].letter, status, statusLabel: STATUS_LABELS.active }
  }
  return { tone: status, glyph: STATUS_GLYPHS[status], status, statusLabel: STATUS_LABELS[status] }
}

/** "N active · N shot down · N lost · N hit target", summed over the source-reported amount. */
export function countsText(counts: Record<AirObjectStatus, number>): string {
  return `${counts.active} active · ${counts.eliminated} shot down · ${counts.lost} lost · ${counts.hit_target} hit target`
}
