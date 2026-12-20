// AbortSignal.any/timeout are missing on older browsers (e.g. iOS Safari < 17.4).
// Without these fallbacks the first fetch throws and the app never leaves "Checking source".

export function fallbackTimeoutSignal(ms: number): AbortSignal {
  const controller = new AbortController()
  setTimeout(() => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms)
  return controller.signal
}

export function fallbackAnySignal(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController()
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason)
      break
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true })
  }
  return controller.signal
}

export function timeoutSignal(ms: number): AbortSignal {
  return typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(ms) : fallbackTimeoutSignal(ms)
}

export function anySignal(signals: AbortSignal[]): AbortSignal {
  return typeof AbortSignal.any === 'function' ? AbortSignal.any(signals) : fallbackAnySignal(signals)
}
