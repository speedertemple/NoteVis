import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { EntityId, EntityRecord, LinkRecord } from '../lib/types'

const TYPE_COLORS: Record<string, string> = {
  note: '#fbbf24',
  person: '#60a5fa',
  event: '#34d399',
}

const MAX_LEVELS = 10

function buildChain(
  startId: EntityId,
  getNeighbors: (id: EntityId) => EntityId[],
  visited: Set<EntityId>,
  maxLevels: number,
): EntityId[][] {
  const levels: EntityId[][] = []
  let frontier = [startId]
  for (let i = 0; i < maxLevels; i++) {
    const next = [
      ...new Set(frontier.flatMap(getNeighbors).filter((id) => !visited.has(id))),
    ]
    if (next.length === 0) break
    next.forEach((id) => visited.add(id))
    levels.push(next)
    frontier = next
  }
  return levels
}

export function ConnectionLadder({
  centerId,
  allEntities,
  allLinks,
  onRemoveLink,
  onAddReference,
}: {
  centerId: EntityId
  allEntities: EntityRecord[]
  allLinks: LinkRecord[]
  onRemoveLink?: (linkId: string) => void
  onAddReference?: () => void
}) {
  const entityById = useMemo(
    () => new Map(allEntities.map((e) => [e.id, e])),
    [allEntities],
  )

  const outgoingMap = useMemo(() => {
    const m = new Map<EntityId, EntityId[]>()
    for (const l of allLinks) {
      if (!m.has(l.fromId)) m.set(l.fromId, [])
      m.get(l.fromId)!.push(l.toId)
    }
    return m
  }, [allLinks])

  const incomingMap = useMemo(() => {
    const m = new Map<EntityId, EntityId[]>()
    for (const l of allLinks) {
      if (!m.has(l.toId)) m.set(l.toId, [])
      m.get(l.toId)!.push(l.fromId)
    }
    return m
  }, [allLinks])

  // Map from neighbor entityId → linkId (direct connections only)
  const directLinkMap = useMemo(() => {
    const m = new Map<EntityId, string>()
    for (const l of allLinks) {
      if (l.fromId === centerId) m.set(l.toId, l.id)
      if (l.toId === centerId) m.set(l.fromId, l.id)
    }
    return m
  }, [allLinks, centerId])

  const { allUpLevels, allDownLevels } = useMemo(() => {
    const visited = new Set<EntityId>([centerId])
    const up = buildChain(centerId, (id) => incomingMap.get(id) ?? [], visited, MAX_LEVELS)
    const down = buildChain(centerId, (id) => outgoingMap.get(id) ?? [], visited, MAX_LEVELS)
    return { allUpLevels: up, allDownLevels: down }
  }, [centerId, incomingMap, outgoingMap])

  // Default order: deepest-above … direct-above → center → direct-below … deepest-below
  const effectiveOrder = useMemo(() => {
    const above = [...allUpLevels].reverse().flat()
    const below = allDownLevels.flat()
    return [...above, centerId, ...below]
  }, [allUpLevels, allDownLevels, centerId])

  const centerEntity = entityById.get(centerId)
  if (!centerEntity) return null

  const isEmpty = allUpLevels.length === 0 && allDownLevels.length === 0

  return (
    <section className="border-t border-white/[0.07] pt-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Connections
        </h2>
        {onAddReference && (
          <button
            type="button"
            className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors"
            onClick={onAddReference}
          >
            + Add reference
          </button>
        )}
      </div>

      {isEmpty ? (
        <p className="text-sm text-zinc-500">
          No connections yet. Add a reference above, or use{' '}
          <code className="rounded bg-white/10 px-1">[[Title]]</code> in the body.
        </p>
      ) : (
        <div className="flex flex-col items-center">
          {effectiveOrder.map((id, idx) => {
            // Center card — no arrows
            if (id === centerId) {
              const accent = TYPE_COLORS[centerEntity.type] ?? '#fbbf24'
              return (
                <div key={id} className="w-full">
                  {idx > 0 && <Connector />}
                  <div className="flex justify-center">
                    <div
                      className="inline-flex items-center gap-2.5 rounded-xl px-5 py-2.5 font-semibold text-zinc-100 shadow-md"
                      style={{
                        border: `1.5px solid ${accent}40`,
                        background: 'rgba(39,39,42,0.9)',
                        boxShadow: `0 0 20px ${accent}12`,
                      }}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: accent }}
                      />
                      {centerEntity.title}
                    </div>
                  </div>
                </div>
              )
            }

            const entity = entityById.get(id)
            if (!entity) return null
            const color = TYPE_COLORS[entity.type] ?? '#fbbf24'
            const linkId = directLinkMap.get(id)

            return (
              <div key={id} className="w-full">
                {idx > 0 && <Connector />}
                <div className="flex items-center justify-center gap-2">
                  {/* Entity pill */}
                  <div className="group relative">
                    <Link
                      to={`/entity/${id}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-zinc-800/60 px-3 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:bg-zinc-700/70 hover:text-zinc-100"
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ background: color }}
                      />
                      {entity.title}
                    </Link>
                    {linkId && onRemoveLink && (
                      <button
                        type="button"
                        className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full border border-white/10 bg-zinc-700 text-[9px] text-zinc-400 transition hover:bg-red-900/60 hover:text-red-400 group-hover:flex"
                        onClick={() => onRemoveLink(linkId)}
                        title="Remove link"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function Connector() {
  return (
    <div className="flex justify-center py-1.5">
      <div className="w-px h-5 bg-white/[0.07]" />
    </div>
  )
}
