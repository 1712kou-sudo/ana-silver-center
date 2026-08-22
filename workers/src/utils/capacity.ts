import type { Fulfillment } from '../types'

export function calcCapacityScore(memberCount: number, employedCount: number): number | null {
  if (employedCount === 0) return null
  return Math.round((memberCount / employedCount) * 100) / 100
}

export function toFulfillmentLevel(score: number | null): Fulfillment {
  if (score === null) return '判定不可'
  if (score >= 2.0) return '高'
  if (score >= 1.2) return '中'
  return '低'
}
