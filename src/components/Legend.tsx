import type { AirShape } from '../types'
import { AirIcon } from './AirIcon'
import { SHAPE_NAMES, TONE_LABELS, type AirTone } from './symbols'

const AGE_TONES: AirTone[] = ['fresh', 'recent', 'old']
const SHAPES: AirShape[] = ['shahed', 'jet', 'decoy', 'fpv', 'cruise', 'ballistic', 'kab', 'unknown']

interface Props {
  trajectoryKm: number
  open: boolean
  setOpen: (open: boolean) => void
}

/** Map legend: colour = age of the last report, shape = type, grey = status, region fills, lines. */
export function Legend({ trajectoryKm, open, setOpen }: Props) {
  return (
    <details className="legend" open={open}>
      {/* React owns the state: the map and the phone drawer each render a legend, and both must agree. */}
      <summary onClick={event => { event.preventDefault(); setOpen(!open) }}>Legend</summary>
      <div className="legend-rows">
        <div className="legend-row"><strong>Colour = age of last report:</strong>
          {AGE_TONES.map(tone => (
            <span key={tone}><AirIcon appearance={{ tone, shape: 'shahed', status: 'active', rotation: null }} size={18} />{TONE_LABELS[tone]}</span>
          ))}
        </div>
        <div className="legend-row"><strong>Shape = type:</strong>
          {SHAPES.map(shape => (
            <span key={shape}><AirIcon appearance={{ tone: 'fresh', shape, status: 'active', rotation: null }} size={18} />{SHAPE_NAMES[shape]}</span>
          ))}
        </div>
        <div className="legend-row">
          <span><AirIcon appearance={{ tone: 'eliminated', shape: 'shahed', status: 'eliminated', rotation: null }} size={18} />Shot down</span>
          <span><AirIcon appearance={{ tone: 'lost', shape: 'shahed', status: 'lost', rotation: null }} size={18} />Lost</span>
          <span><AirIcon appearance={{ tone: 'hit_target', shape: 'shahed', status: 'hit_target', rotation: null }} size={18} />Hit target</span>
        </div>
        <div className="legend-row">
          <span><span className="swatch region-whole" aria-hidden="true" />Alert: whole oblast</span>
          <span><span className="swatch region-part" aria-hidden="true" />Alert: part of oblast</span>
        </div>
        <div className="legend-row">
          <span><span className="legend-line trail" aria-hidden="true" />Trail (source positions)</span>
          <span><span className="legend-line" aria-hidden="true" />Trajectory ({trajectoryKm} km on source heading)</span>
        </div>
      </div>
    </details>
  )
}
