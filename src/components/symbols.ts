import type { AirObjectStatus, AirShape, TargetObservation } from '../types'
import { ageClass, type AgeClass } from '../lib/freshness'

type Category = NonNullable<TargetObservation['category']>

export const CATEGORY_NAMES: Record<Category, string> = {
  drone: 'Drones',
  missile: 'Missiles',
  bomb: 'Bombs',
  unknown: 'Unclassified'
}

export const STATUS_LABELS: Record<AirObjectStatus, string> = {
  active: 'Active',
  eliminated: 'Shot down',
  lost: 'Lost',
  hit_target: 'Hit target'
}

/** Colour tone: report age for active objects, status grey otherwise (docs/UI_DESIGN.md §5). */
export type AirTone = AgeClass | Exclude<AirObjectStatus, 'active'>

export const TONE_LABELS: Record<AirTone, string> = {
  fresh: '< 5 min',
  recent: '5–15 min',
  old: '15–60 min',
  eliminated: 'Shot down',
  lost: 'Lost',
  hit_target: 'Hit target'
}

/** Fill and glyph colours per tone (white glyphs only where contrast is at least 3:1). */
export const TONE_COLOURS: Record<AirTone, { fill: string; glyph: string }> = {
  fresh: { fill: '#d92d20', glyph: '#ffffff' },
  recent: { fill: '#f79009', glyph: '#17212b' },
  old: { fill: '#b7954a', glyph: '#17212b' },
  eliminated: { fill: '#98a2b3', glyph: '#17212b' },
  lost: { fill: '#ffffff', glyph: '#475467' },
  hit_target: { fill: '#475467', glyph: '#ffffff' }
}

export const SHAPE_NAMES: Record<AirShape, string> = {
  shahed: 'Shahed / attack drone',
  jet: 'Jet Shahed',
  fpv: 'FPV drone',
  decoy: 'Decoy drone',
  cruise: 'Cruise missile',
  ballistic: 'Ballistic missile',
  kab: 'KAB / bomb',
  unknown: 'Unclassified'
}

/** Glyphs point north at heading 0, drawn in a 28×28 box centred on 0,0. `C` is replaced by the glyph colour. */
const GLYPHS: Record<AirShape, string> = {
  shahed: '<path d="M0,-9 L8,7 L0,3 L-8,7 Z" fill="C"/>',
  jet: '<path d="M0,-10 L2,-2 L7,6 L2,5 L0,9 L-2,5 L-7,6 L-2,-2 Z" fill="C"/>',
  fpv: '<path d="M-6,-6 L6,6 M6,-6 L-6,6" stroke="C" stroke-width="2"/><circle cx="-6" cy="-6" r="3" fill="C"/><circle cx="6" cy="-6" r="3" fill="C"/><circle cx="-6" cy="6" r="3" fill="C"/><circle cx="6" cy="6" r="3" fill="C"/>',
  decoy: '<path d="M0,-9 L8,7 L0,3 L-8,7 Z" fill="none" stroke="C" stroke-width="1.8"/>',
  cruise: '<path d="M0,-11 L2,-7 L2,1 L7,4 L2,4 L2,7 L4,10 L-4,10 L-2,7 L-2,4 L-7,4 L-2,1 L-2,-7 Z" fill="C"/>',
  ballistic: '<path d="M0,-12 L3,-6 L3,7 L6,11 L-6,11 L-3,7 L-3,-6 Z" fill="C"/>',
  kab: '<ellipse cy="-1" rx="4" ry="8" fill="C"/><path d="M-6,10 L6,10 L2,5 L-2,5 Z" fill="C"/>',
  unknown: '<text y="5" text-anchor="middle" font-size="14" font-weight="800" fill="C">?</text>'
}

const STATUS_MARKS: Record<Exclude<AirObjectStatus, 'active'>, string> = {
  eliminated: '<circle cx="10" cy="-10" r="6" fill="#17212b"/><path d="M7.5,-12.5 L12.5,-7.5 M12.5,-12.5 L7.5,-7.5" stroke="#fff" stroke-width="1.8"/>',
  lost: '<circle cx="10" cy="-10" r="6" fill="#475467"/><text x="10" y="-6.5" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">?</text>',
  hit_target: '<circle cx="10" cy="-10" r="6" fill="#17212b"/><path d="M10,-14 L10,-6 M6,-10 L14,-10 M7.2,-12.8 L12.8,-7.2 M12.8,-12.8 L7.2,-7.2" stroke="#fff" stroke-width="1.4"/>'
}

export interface AirAppearance {
  tone: AirTone
  shape: AirShape
  status: AirObjectStatus
  statusLabel: string
  /** Rotation in degrees, only for active objects with a source-provided heading. */
  rotation: number | null
}

export function airAppearance(object: TargetObservation, now = Date.now()): AirAppearance {
  const status = object.status ?? 'active'
  const heading = object.headingDegrees
  return {
    tone: status === 'active' ? ageClass(object.observedAt, now) : status,
    shape: object.shape ?? 'unknown',
    status,
    statusLabel: STATUS_LABELS[status],
    rotation: status === 'active' && typeof heading === 'number' && Number.isFinite(heading) ? Math.round(heading) : null
  }
}

/**
 * SVG markup for an air-object icon. Contains only fixed strings and validated numbers, never source text,
 * so it is safe to use as marker HTML.
 */
export function airIconSvg({ tone, shape, status, rotation }: Pick<AirAppearance, 'tone' | 'shape' | 'status' | 'rotation'>, size = 34): string {
  const { fill, glyph } = TONE_COLOURS[tone]
  const disc = status === 'lost'
    ? `<circle r="13" fill="#fff" stroke="#98a2b3" stroke-width="2" stroke-dasharray="3 2"/>`
    : `<circle r="13" fill="${fill}" stroke="#fff" stroke-width="2"/>`
  const body = GLYPHS[shape].replaceAll('"C"', `"${glyph}"`)
  const rotate = rotation !== null ? ` transform="rotate(${rotation})"` : ''
  const mark = status === 'active' ? '' : STATUS_MARKS[status]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-17 -17 34 34" aria-hidden="true" focusable="false">${disc}<g${rotate}>${body}</g>${mark}</svg>`
}

/** "N active · N shot down · N lost · N hit target", summed over the source-reported amount. */
export function countsText(counts: Record<AirObjectStatus, number>): string {
  return `${counts.active} active · ${counts.eliminated} shot down · ${counts.lost} lost · ${counts.hit_target} hit target`
}
