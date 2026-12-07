// Time ranges and chart buckets for the Analytics page. Pure, so the server and the tests share it.

export const RANGES = ['24h', '7d', '30d', 'all'] as const
export type Range = (typeof RANGES)[number]

export const isRange = (v: unknown): v is Range => typeof v === 'string' && (RANGES as readonly string[]).includes(v)

const HOUR = 3_600_000
const DAY = 24 * HOUR
const WEEK = 7 * DAY

/** Start of the window in ms. `all` starts at 0. */
export function rangeStart(range: Range, now: number): number {
  if (range === '24h') return now - DAY
  if (range === '7d') return now - 7 * DAY
  if (range === '30d') return now - 30 * DAY
  return 0
}

export interface Buckets {
  /** Start of the first bucket, ms. */
  start: number
  /** Width of every bucket, ms. */
  size: number
  count: number
}

/**
 * Chart buckets: hourly for 24h, daily for 7d and 30d. For All, the span since the first data point
 * decides: hourly under 2 days, daily under 45 days, weekly after that (about monthly past 60 weeks).
 */
export function buildBuckets(range: Range, now: number, firstTs?: number): Buckets {
  if (range === '24h') return { start: now - 24 * HOUR, size: HOUR, count: 24 }
  if (range === '7d') return { start: now - 7 * DAY, size: DAY, count: 7 }
  if (range === '30d') return { start: now - 30 * DAY, size: DAY, count: 30 }
  const first = firstTs && firstTs > 0 && firstTs < now ? firstTs : now - 7 * DAY
  const span = now - first
  let size = span <= 2 * DAY ? HOUR : span <= 45 * DAY ? DAY : WEEK
  if (Math.ceil(span / size) > 60) size = 30 * DAY
  const count = Math.max(1, Math.ceil((span + 1) / size))
  // Align the last bucket to `now` so the newest point is always the latest data.
  return { start: now - count * size + 1, size, count }
}

/** Which bucket a timestamp falls in, or -1 when it is outside. */
export function bucketIndex(b: Buckets, ts: number): number {
  const i = Math.floor((ts - b.start) / b.size)
  return i >= 0 && i < b.count ? i : -1
}

/** Start time of bucket i. */
export const bucketTime = (b: Buckets, i: number): number => b.start + i * b.size
