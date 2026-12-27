/** User-configurable limits. */
/** Regional alerts come from a snapshot published every ~5 min, so polling faster is pointless. */
export const REFRESH_LIMITS = { default: 300, min: 60, max: 900 }
/** mapa.ua air objects: 15 s default (per the requirements); the API caches responses for 5 s. */
export const AIR_REFRESH_LIMITS = { default: 15, min: 10, max: 300 }
export const RADIUS_LIMITS = { default: 100, min: 10, max: 1000 }
export const TRAJECTORY_LIMITS = { default: 25, min: 5, max: 500 }

/** "My location": the browser is asked for its best position and reports again whenever it changes. */
export const LIVE_LOCATION = { timeoutMs: 15_000, minMoveM: 10, roughAccuracyM: 5000 }

/** A target counts as heading toward the selected point when its source heading is within this angle of it. */
export const ARRIVAL_ESTIMATE = { headingToleranceDeg: 20 }
