/** Cap weather-tile prefetch so the frame on screen keeps the browser connection pool. */

export const RADAR_PREFETCH_CONCURRENCY = 3
export const RADAR_SCRUB_COALESCE_MS = 80

export async function runPrefetchPool(
  jobs: Array<() => Promise<unknown>>,
  concurrency: number,
  signal: AbortSignal,
): Promise<void> {
  const limit = Math.max(1, Math.floor(concurrency) || 1)
  let next = 0
  const worker = async () => {
    while (!signal.aborted) {
      const index = next
      next += 1
      if (index >= jobs.length) return
      try {
        await jobs[index]()
      } catch {
        // Prefetch misses stay out of the playback path.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(jobs.length, 1)) }, () => worker()))
}
