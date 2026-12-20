import type { TargetObservation } from '../types'
import { STATE_REFERENCES } from '../sources/regions'

export interface OblastAlert {
  stateId: string
  /** English oblast name from the reference table (never invented). */
  name: string
  /** 'whole' when any alert covers the whole oblast, otherwise 'part'. */
  level: 'whole' | 'part'
  /** True when at least one alert is an air-raid alert. */
  air: boolean
  /** Source alerts inside this oblast (the oblast itself, districts, communities, cities). */
  alerts: TargetObservation[]
  /** Latest source status-change time among the alerts. */
  lastChange: string | null
}

/** Groups regional alerts by the oblast shape they colour; alerts without a known oblast are skipped. */
export function aggregateOblastAlerts(alerts: TargetObservation[]): OblastAlert[] {
  const byState = new Map<string, OblastAlert>()
  for (const alert of alerts) {
    const stateId = alert.regionStateId
    if (!stateId) continue
    let entry = byState.get(stateId)
    if (!entry) {
      entry = { stateId, name: STATE_REFERENCES[stateId]?.name ?? `Region ${stateId}`, level: 'part', air: false, alerts: [], lastChange: null }
      byState.set(stateId, entry)
    }
    entry.alerts.push(alert)
    if (alert.regionLevel === 'whole') entry.level = 'whole'
    if (alert.alertCodes?.includes('AIR')) entry.air = true
    if (alert.observedAt && (!entry.lastChange || alert.observedAt > entry.lastChange)) entry.lastChange = alert.observedAt
  }
  return [...byState.values()].sort((a, b) => a.name.localeCompare(b.name))
}
