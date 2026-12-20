export class RetryableError extends Error {}

export interface RetryOptions {
  retries: number
  baseDelayMs: number
  signal?: AbortSignal
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    }, { once: true })
  })
}

/** Runs `task`, retrying only RetryableError/TypeError with bounded exponential backoff. */
export async function withRetry<T>(task: () => Promise<T>, options: RetryOptions): Promise<T> {
  const wait = options.sleep ?? sleep
  for (let attempt = 0; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      const retryable = error instanceof RetryableError || error instanceof TypeError
      if (!retryable || attempt >= options.retries || options.signal?.aborted) throw error
      await wait(options.baseDelayMs * 2 ** attempt, options.signal)
    }
  }
}

/** Polling delay after `failures` consecutive failures: doubles, capped at `maxSeconds`. */
export function backoffDelaySeconds(intervalSeconds: number, failures: number, maxSeconds: number): number {
  if (failures <= 0) return intervalSeconds
  return Math.min(intervalSeconds * 2 ** Math.min(failures, 10), Math.max(maxSeconds, intervalSeconds))
}
