export type Trend = 'decreased' | 'increased' | 'unchanged' | 'none'

export function getTrend(current: number, previous: number | undefined, epsilon = 0.05): Trend {
  if (previous === undefined) return 'none'
  if (Math.abs(current - previous) <= epsilon) return 'unchanged'
  return current < previous ? 'decreased' : 'increased'
}
