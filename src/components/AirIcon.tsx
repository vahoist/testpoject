import { airIconSvg, type AirAppearance } from './symbols'

interface Props {
  appearance: Pick<AirAppearance, 'tone' | 'shape' | 'status' | 'rotation'>
  size?: number
}

/** Inline air-object icon (same SVG as the map marker). The markup is built from fixed strings only. */
export function AirIcon({ appearance, size = 24 }: Props) {
  return (
    <span className={`air-glyph tone-${appearance.tone}`} aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: airIconSvg(appearance, size) }} />
  )
}
