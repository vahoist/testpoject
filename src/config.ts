/** User-configurable limits. Refresh is bounded below by the snapshot cadence to avoid pointless polling. */
export const REFRESH_LIMITS = { default: 300, min: 60, max: 900 }
export const RADIUS_LIMITS = { default: 100, min: 10, max: 1000 }
export const TRAJECTORY_LIMITS = { default: 25, min: 5, max: 500 }
