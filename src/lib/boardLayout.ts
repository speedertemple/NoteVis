import type { BoardNodeRecord, ClumpRecord, EntityId, LinkRecord } from './types'

/** Approximate card dimensions for spacing (main = larger, small = satellite). */
const MAIN_CARD_WIDTH = 280
const SMALL_CARD_WIDTH = 200
const PADDING = 120
const GAP_BETWEEN_COMPONENTS = 160

/** Build undirected adjacency and degree for entities on board. */
function buildGraph(
  boardEntityIds: Set<EntityId>,
  links: LinkRecord[],
): { adj: Map<EntityId, Set<EntityId>>; degree: Map<EntityId, number> } {
  const adj = new Map<EntityId, Set<EntityId>>()
  const degree = new Map<EntityId, number>()
  for (const id of boardEntityIds) {
    adj.set(id, new Set())
    degree.set(id, 0)
  }
  for (const l of links) {
    if (boardEntityIds.has(l.fromId) && boardEntityIds.has(l.toId) && l.fromId !== l.toId) {
      adj.get(l.fromId)!.add(l.toId)
      adj.get(l.toId)!.add(l.fromId)
      degree.set(l.fromId, degree.get(l.fromId)! + 1)
      degree.set(l.toId, degree.get(l.toId)! + 1)
    }
  }
  return { adj, degree }
}

/** Get connected components (each component = array of entity ids). */
function getConnectedComponents(
  boardEntityIds: EntityId[],
  adj: Map<EntityId, Set<EntityId>>,
): EntityId[][] {
  const visited = new Set<EntityId>()
  const components: EntityId[][] = []
  for (const id of boardEntityIds) {
    if (visited.has(id)) continue
    const stack: EntityId[] = [id]
    const comp: EntityId[] = []
    while (stack.length > 0) {
      const cur = stack.pop()!
      if (visited.has(cur)) continue
      visited.add(cur)
      comp.push(cur)
      for (const next of adj.get(cur) ?? []) {
        if (!visited.has(next)) stack.push(next)
      }
    }
    components.push(comp)
  }
  return components
}

/** In each component, pick hub nodes (main cards): top by degree, at least 1, at most 2. */
function pickHubs(comp: EntityId[], degree: Map<EntityId, number>): Set<EntityId> {
  const sorted = [...comp].sort((a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0))
  const n = Math.min(2, Math.max(1, Math.ceil(sorted.length / 2)))
  return new Set(sorted.slice(0, n))
}

/** Min distance between adjacent satellites on the ring (well spaced, not cramped). */
const MIN_CHORD = Math.max(MAIN_CARD_WIDTH, SMALL_CARD_WIDTH) + 80

/** Min satellite radius so satellites don't overlap the hub(s). Hubs stay centered and focused. */
const HUB_HALF = Math.ceil(MAIN_CARD_WIDTH / 2)
const HUB_SPACING = HUB_HALF + 24
const MIN_RADIUS_ONE_HUB = HUB_HALF + Math.ceil(SMALL_CARD_WIDTH / 2) + 48
const MIN_RADIUS_TWO_HUBS = HUB_SPACING + HUB_HALF + Math.ceil(SMALL_CARD_WIDTH / 2) + 48

/** Base radius so the ring feels roomy and hubs are clearly the focus. */
const BASE_SATELLITE_RADIUS = 320

/** Radius for satellite ring: well spaced, with hubs visually central. */
function satelliteRadius(satelliteCount: number, hubCount: number): number {
  const minFromHubs = hubCount >= 2 ? MIN_RADIUS_TWO_HUBS : MIN_RADIUS_ONE_HUB
  if (satelliteCount <= 1) return Math.max(minFromHubs, BASE_SATELLITE_RADIUS)
  const n = Math.max(2, satelliteCount)
  const rFromChord = MIN_CHORD / (2 * Math.sin(Math.PI / n))
  return Math.max(minFromHubs, BASE_SATELLITE_RADIUS, Math.ceil(rFromChord))
}

/** Place one component in a hub-and-spoke (spider web) pattern: hubs near center, satellites on a ring. */
function placeComponent(
  comp: EntityId[],
  hubs: Set<EntityId>,
  adj: Map<EntityId, Set<EntityId>>,
  centerX: number,
  centerY: number,
): Map<EntityId, { x: number; y: number }> {
  const result = new Map<EntityId, { x: number; y: number }>()
  const hubList = comp.filter((id) => hubs.has(id))
  const satList = comp.filter((id) => !hubs.has(id))

  const satRadius = satelliteRadius(satList.length, hubList.length)

  if (hubList.length === 1) {
    result.set(hubList[0], { x: centerX, y: centerY })
  } else if (hubList.length >= 2) {
    result.set(hubList[0], { x: centerX - HUB_SPACING, y: centerY })
    result.set(hubList[1], { x: centerX + HUB_SPACING, y: centerY })
  }

  if (satList.length === 0) return result

  const getPrimaryHub = (id: EntityId): EntityId | null => {
    const neighbors = adj.get(id)
    if (!neighbors) return null
    for (const h of hubList) {
      if (neighbors.has(h)) return h
    }
    return null
  }

  // Order satellites to minimize edge crossings: group by primary hub, then order so
  // linked satellites are adjacent on the ring (greedy chain).
  const ordered: EntityId[] = []

  // Group by primary hub for initial ordering
  const byHub = new Map<EntityId | string, EntityId[]>()
  for (const id of satList) {
    const hub = getPrimaryHub(id) ?? '_none'
    if (!byHub.has(hub)) byHub.set(hub, [])
    byHub.get(hub)!.push(id)
  }
  const hubOrder: (EntityId | string)[] = [...hubList, '_none'].filter((h) => byHub.has(h))

  for (const hub of hubOrder) {
    const group = byHub.get(hub) ?? []
    if (group.length === 0) continue
    const inGroup = new Set(group)
    const chain: EntityId[] = []
    // Start with node that has most links to other satellites in this group
    let best = group[0]
    let bestLinks = 0
    for (const id of group) {
      const linksToGroup = [...(adj.get(id) ?? [])].filter((n) => inGroup.has(n)).length
      if (linksToGroup > bestLinks) {
        bestLinks = linksToGroup
        best = id
      }
    }
    chain.push(best)
    inGroup.delete(best)
    while (chain.length < group.length) {
      const last = chain[chain.length - 1]
      const neighbors = [...(adj.get(last) ?? [])].filter((n) => inGroup.has(n))
      let next: EntityId | null = null
      if (neighbors.length > 0) {
        // Pick neighbor with most links to rest of group (keeps dense subgraphs adjacent)
        next = neighbors.reduce((a, b) => {
          const aLinks = [...(adj.get(a) ?? [])].filter((n) => inGroup.has(n)).length
          const bLinks = [...(adj.get(b) ?? [])].filter((n) => inGroup.has(n)).length
          return bLinks > aLinks ? b : a
        })
      }
      if (!next) {
        next = [...inGroup].sort((a, b) => {
          const aToChain = [...(adj.get(a) ?? [])].filter((n) => chain.includes(n)).length
          const bToChain = [...(adj.get(b) ?? [])].filter((n) => chain.includes(n)).length
          return bToChain - aToChain
        })[0]
      }
      chain.push(next)
      inGroup.delete(next)
    }
    ordered.push(...chain)
  }

  const n = ordered.length
  for (let i = 0; i < n; i++) {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2
    result.set(ordered[i], {
      x: Math.round(centerX + satRadius * Math.cos(angle)),
      y: Math.round(centerY + satRadius * Math.sin(angle)),
    })
  }

  return result
}

/** Bounding box for a component (hub/satellite layout). */
function getComponentBounds(_compSize: number, hubCount: number, satelliteCount: number): { width: number; height: number } {
  const r = satelliteRadius(satelliteCount, hubCount)
  const margin = Math.max(MAIN_CARD_WIDTH, SMALL_CARD_WIDTH) / 2 + PADDING
  const size = 2 * r + 2 * margin
  return { width: size, height: size }
}

/**
 * Compute positions for all board nodes:
 * - Connected components are spaced in a 2D grid with gaps.
 * - Within each component: hub nodes (high degree) near center, satellites on a ring (spider web).
 * - Reduces edge crossings by grouping satellites by their main connection.
 */
export function computeLayout(
  boardNodes: BoardNodeRecord[],
  links: LinkRecord[],
): Map<EntityId, { x: number; y: number }> {
  const boardEntityIds = boardNodes.map((b) => b.entityId)
  const idSet = new Set(boardEntityIds)
  const { adj, degree } = buildGraph(idSet, links)
  const components = getConnectedComponents(boardEntityIds, adj)

  const result = new Map<EntityId, { x: number; y: number }>()

  // Prefer one component per row if few; otherwise pack in grid
  const maxRowWidth = 1400
  const boxes: { width: number; height: number; comp: EntityId[] }[] = components.map((comp) => {
    const hubs = pickHubs(comp, degree)
    const satCount = comp.length - hubs.size
    const size = getComponentBounds(comp.length, hubs.size, satCount)
    return { ...size, comp }
  })

  let x = 0
  let y = 0
  let rowHeight = 0

  for (const box of boxes) {
    if (x + box.width > maxRowWidth && x > 0) {
      x = 0
      y += rowHeight + GAP_BETWEEN_COMPONENTS
      rowHeight = 0
    }
    const centerX = x + box.width / 2
    const centerY = y + box.height / 2
    const hubs = pickHubs(box.comp, degree)
    const positions = placeComponent(box.comp, hubs, adj, centerX, centerY)
    for (const [id, pos] of positions) {
      result.set(id, pos)
    }
    rowHeight = Math.max(rowHeight, box.height)
    x += box.width + GAP_BETWEEN_COMPONENTS
  }

  return result
}

/**
 * Clump-aware layout: groups board entities by clump membership, places each
 * clump's cards in a tight grid, then packs groups into rows without overlap.
 * Ungrouped entities are grouped by link connectivity, each component as its own group.
 */
export function computeClumpLayout(
  boardNodes: BoardNodeRecord[],
  clumps: ClumpRecord[],
  links: LinkRecord[],
): Map<EntityId, { x: number; y: number }> {
  const CARD_W = 280
  const CARD_H = 240
  const COL_GAP = 48
  const ROW_GAP = 48
  const GROUP_PAD = 44
  const GROUP_GAP = 100
  const MAX_ROW_W = 2200
  const MAX_COLS = 3

  const boardEntityIds = new Set(boardNodes.map((b) => b.entityId))

  // Assign each board entity to the first clump (in array order) that contains it
  const entityToClump = new Map<EntityId, string>()
  for (const clump of clumps) {
    for (const id of clump.entityIds ?? []) {
      if (boardEntityIds.has(id) && !entityToClump.has(id)) {
        entityToClump.set(id, clump.id)
      }
    }
  }

  // Build per-clump groups and collect ungrouped IDs
  const clumpGroups = new Map<string, EntityId[]>()
  const ungrouped: EntityId[] = []
  for (const id of boardEntityIds) {
    const clumpId = entityToClump.get(id)
    if (clumpId) {
      if (!clumpGroups.has(clumpId)) clumpGroups.set(clumpId, [])
      clumpGroups.get(clumpId)!.push(id)
    } else {
      ungrouped.push(id)
    }
  }

  // Lay out N entities in a compact grid, returning positions relative to (0,0) + bounding size
  function layoutGrid(ids: EntityId[]): {
    positions: Map<EntityId, { x: number; y: number }>
    width: number
    height: number
  } {
    const n = ids.length
    const cols = n === 1 ? 1 : Math.min(MAX_COLS, Math.ceil(Math.sqrt(n)))
    const rows = Math.ceil(n / cols)
    const positions = new Map<EntityId, { x: number; y: number }>()
    for (let i = 0; i < n; i++) {
      positions.set(ids[i], {
        x: GROUP_PAD + (i % cols) * (CARD_W + COL_GAP),
        y: GROUP_PAD + Math.floor(i / cols) * (CARD_H + ROW_GAP),
      })
    }
    return {
      positions,
      width: GROUP_PAD * 2 + cols * CARD_W + (cols - 1) * COL_GAP,
      height: GROUP_PAD * 2 + rows * CARD_H + (rows - 1) * ROW_GAP,
    }
  }

  const groups: { positions: Map<EntityId, { x: number; y: number }>; width: number; height: number }[] = []

  // Clump groups first (stable order = clumps array order)
  for (const clump of clumps) {
    const ids = clumpGroups.get(clump.id)
    if (!ids || ids.length === 0) continue
    groups.push(layoutGrid(ids))
  }

  // Ungrouped entities — split into link-connected components so related cards stay together
  if (ungrouped.length > 0) {
    const ungroupedSet = new Set(ungrouped)
    const adj = new Map<EntityId, Set<EntityId>>()
    for (const id of ungrouped) adj.set(id, new Set())
    for (const l of links) {
      if (ungroupedSet.has(l.fromId) && ungroupedSet.has(l.toId)) {
        adj.get(l.fromId)!.add(l.toId)
        adj.get(l.toId)!.add(l.fromId)
      }
    }
    const visited = new Set<EntityId>()
    for (const start of ungrouped) {
      if (visited.has(start)) continue
      const stack = [start]
      const comp: EntityId[] = []
      while (stack.length > 0) {
        const cur = stack.pop()!
        if (visited.has(cur)) continue
        visited.add(cur)
        comp.push(cur)
        for (const next of adj.get(cur) ?? []) {
          if (!visited.has(next)) stack.push(next)
        }
      }
      groups.push(layoutGrid(comp))
    }
  }

  // Pack groups left-to-right in rows, wrapping before exceeding MAX_ROW_W
  const result = new Map<EntityId, { x: number; y: number }>()
  let x = 0
  let y = 0
  let rowHeight = 0
  for (const group of groups) {
    if (x > 0 && x + group.width > MAX_ROW_W) {
      x = 0
      y += rowHeight + GROUP_GAP
      rowHeight = 0
    }
    for (const [id, pos] of group.positions) {
      result.set(id, { x: x + pos.x, y: y + pos.y })
    }
    rowHeight = Math.max(rowHeight, group.height)
    x += group.width + GROUP_GAP
  }

  return result
}

/** Which entities are "main" (hubs) for card sizing. Same logic as layout. */
export function getMainEntityIds(
  boardEntityIds: EntityId[],
  links: LinkRecord[],
): Set<EntityId> {
  const idSet = new Set(boardEntityIds)
  const { adj, degree } = buildGraph(idSet, links)
  const components = getConnectedComponents(boardEntityIds, adj)
  const main = new Set<EntityId>()
  for (const comp of components) {
    const hubs = pickHubs(comp, degree)
    hubs.forEach((id) => main.add(id))
  }
  return main
}
