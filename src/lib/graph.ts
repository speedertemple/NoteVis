import type { EntityId, LinkRecord } from './types'

export function linkKeyUndirected(a: EntityId, b: EntityId): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`
}

export function uniqueUndirectedPairs(links: LinkRecord[]): Array<{ a: EntityId; b: EntityId }> {
  const seen = new Set<string>()
  const out: Array<{ a: EntityId; b: EntityId }> = []
  for (const l of links) {
    const k = linkKeyUndirected(l.fromId, l.toId)
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ a: l.fromId, b: l.toId })
  }
  return out
}

