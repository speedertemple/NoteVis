import { db } from './db'
import { newId, nowIso } from './ids'
import type { BoardNodeRecord, ClumpId, ClumpRecord, EntityDraft, EntityId, EntityRecord, LinkId, LinkRecord } from './types'

/** Normalize for flexible title matching: trim, lowercase, collapse spaces. */
function normalizeTitle(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/** Parse [[Title]] wiki-style links from body. Handles [[ Title ]], [[Title]], extra spaces. */
export function parseWikiLinkTitles(body: string): string[] {
  if (!body || typeof body !== 'string') return []
  const matches = [...body.matchAll(/\[\[\s*([^\]]+?)\s*\]\]/g)]
  const titles = matches.map((m) => m[1].trim().replace(/\s+/g, ' ')).filter(Boolean)
  return [...new Set(titles)]
}

/** Find an entity whose title matches (flexible: normalized comparison). */
export function findEntityByTitle(allEntities: EntityRecord[], title: string): EntityRecord | undefined {
  const norm = normalizeTitle(title)
  if (!norm) return undefined
  return allEntities.find((e) => normalizeTitle(e.title) === norm)
}

/** Segment body for display: text, resolved [[links]], and unresolved [[links]]. */
export type BodySegment =
  | { type: 'text'; content: string }
  | { type: 'link'; content: string; entity: EntityRecord }
  | { type: 'unresolved'; content: string }

const WIKI_LINK_RE = /\[\[\s*([^\]]+?)\s*\]\]/g

export function getBodySegments(
  body: string,
  allEntities: EntityRecord[],
  fromId?: EntityId,
): BodySegment[] {
  if (!body || typeof body !== 'string') return [{ type: 'text', content: body || '' }]
  const segments: BodySegment[] = []
  let lastEnd = 0
  for (const m of body.matchAll(WIKI_LINK_RE)) {
    const fullMatch = m[0]
    const inner = m[1].trim().replace(/\s+/g, ' ')
    if (lastEnd < m.index!) {
      segments.push({ type: 'text', content: body.slice(lastEnd, m.index) })
    }
    const entity = findEntityByTitle(allEntities, inner)
    if (entity && entity.id !== fromId) {
      segments.push({ type: 'link', content: entity.title, entity })
    } else {
      segments.push({ type: 'unresolved', content: inner })
    }
    lastEnd = m.index! + fullMatch.length
  }
  if (lastEnd < body.length) {
    segments.push({ type: 'text', content: body.slice(lastEnd) })
  }
  return segments.length ? segments : [{ type: 'text', content: body }]
}

/** Create links from this entity to any entity whose title appears as [[Title]] in body. Runs on create and update. */
export async function createLinksFromBody(
  fromId: EntityId,
  body: string,
  allEntities: EntityRecord[],
): Promise<void> {
  const titles = parseWikiLinkTitles(body)
  for (const title of titles) {
    const target = findEntityByTitle(allEntities, title)
    if (target && target.id !== fromId) {
      await createLink(fromId, target.id)
    }
  }
}

/** Min distance from centroid so cards don't overlap. */
const PLACEMENT_RADIUS = 220

/** Pick a position for a new board card: at a fixed radius from linked entities (or board centroid) so cards don't overlap. */
export function getSmartPosition(
  boardNodes: BoardNodeRecord[],
  linkedEntityIds: EntityId[],
): { x: number; y: number } {
  const onBoard = boardNodes.filter((b) => linkedEntityIds.includes(b.entityId))
  const use = onBoard.length > 0 ? onBoard : boardNodes
  if (use.length === 0) return { x: 200, y: 200 }
  const cx = use.reduce((s, b) => s + b.x, 0) / use.length
  const cy = use.reduce((s, b) => s + b.y, 0) / use.length
  const angle = Math.random() * Math.PI * 2
  return {
    x: Math.round(cx + PLACEMENT_RADIUS * Math.cos(angle)),
    y: Math.round(cy + PLACEMENT_RADIUS * Math.sin(angle)),
  }
}

export async function createEntity(draft: EntityDraft): Promise<EntityRecord> {
  const t = nowIso()
  const entity: EntityRecord = {
    id: newId(),
    type: draft.type,
    title: draft.title.trim() || '(untitled)',
    body: draft.body ?? '',
    eventDate: draft.type === 'event' ? (draft.eventDate || undefined) : undefined,
    createdAt: t,
    updatedAt: t,
  }
  await db.entities.add(entity)
  return entity
}

export async function updateEntity(id: EntityId, patch: Partial<Omit<EntityRecord, 'id' | 'createdAt'>>): Promise<void> {
  const updatedAt = nowIso()
  await db.entities.update(id, { ...patch, updatedAt })
}

export async function deleteEntity(id: EntityId): Promise<void> {
  await db.transaction('rw', db.entities, db.links, db.boardNodes, async () => {
    await db.entities.delete(id)
    await db.links.where('fromId').equals(id).delete()
    await db.links.where('toId').equals(id).delete()
    await db.boardNodes.delete(id)
  })
}

export async function createLink(fromId: EntityId, toId: EntityId): Promise<LinkRecord> {
  if (fromId === toId) {
    throw new Error('Cannot link an entity to itself.')
  }

  const existing = await db.links.where('[fromId+toId]').equals([fromId, toId]).first()
  if (existing) return existing

  const link: LinkRecord = {
    id: newId() as LinkId,
    fromId,
    toId,
    createdAt: nowIso(),
  }
  await db.links.add(link)
  return link
}

export async function deleteLink(linkId: LinkId): Promise<void> {
  await db.links.delete(linkId)
}

export async function addEntityToBoard(entityId: EntityId, position?: { x: number; y: number }): Promise<BoardNodeRecord> {
  const updatedAt = nowIso()
  const record: BoardNodeRecord = {
    entityId,
    x: position?.x ?? Math.round((Math.random() - 0.5) * 300),
    y: position?.y ?? Math.round((Math.random() - 0.5) * 200),
    updatedAt,
  }
  await db.boardNodes.put(record)
  await addEntityToClumpsByLink(entityId)
  return record
}

/** If this entity is linked to any entity in a clump, add it to that clump. */
async function addEntityToClumpsByLink(entityId: EntityId): Promise<void> {
  const linkedIds = await getLinkedEntityIds(entityId)
  if (linkedIds.length === 0) return
  const linkedSet = new Set(linkedIds)
  const clumps = await db.clumps.toArray()
  const now = nowIso()
  for (const clump of clumps) {
    const hasLink = clump.entityIds.some((id) => linkedSet.has(id))
    if (hasLink && !clump.entityIds.includes(entityId)) {
      await db.clumps.update(clump.id, {
        entityIds: [...clump.entityIds, entityId],
        updatedAt: now,
      })
    }
  }
}

/** Add entity to board at a position near any linked entities that are already on the board. */
export async function addEntityToBoardSmart(entityId: EntityId): Promise<BoardNodeRecord> {
  const [linksFrom, linksTo] = await Promise.all([
    db.links.where('fromId').equals(entityId).toArray(),
    db.links.where('toId').equals(entityId).toArray(),
  ])
  const linkedIds: EntityId[] = [
    ...linksFrom.map((l) => l.toId),
    ...linksTo.map((l) => l.fromId),
  ]
  const boardNodes = await db.boardNodes.toArray()
  const position = getSmartPosition(boardNodes, linkedIds)
  return addEntityToBoard(entityId, position)
}

export async function updateBoardPosition(entityId: EntityId, x: number, y: number): Promise<void> {
  await db.boardNodes.put({ entityId, x, y, updatedAt: nowIso() })
}

export async function removeEntityFromBoard(entityId: EntityId): Promise<void> {
  await db.boardNodes.delete(entityId)
}

/** Run layout by links and persist all board positions (grouped by connections, no overlap). */
export async function runBoardLayout(): Promise<void> {
  const { computeLayout } = await import('./boardLayout')
  const boardNodes = await db.boardNodes.toArray()
  const links = await db.links.toArray()
  const positions = computeLayout(boardNodes, links)
  const updatedAt = nowIso()
  await db.transaction('rw', db.boardNodes, async () => {
    for (const node of boardNodes) {
      const pos = positions.get(node.entityId)
      const x = pos ? pos.x : node.x
      const y = pos ? pos.y : node.y
      await db.boardNodes.put({ ...node, x, y, updatedAt })
    }
  })
}

/** Get all entity ids linked to this one (outgoing + incoming). */
export async function getLinkedEntityIds(entityId: EntityId): Promise<EntityId[]> {
  const [from, to] = await Promise.all([
    db.links.where('fromId').equals(entityId).toArray(),
    db.links.where('toId').equals(entityId).toArray(),
  ])
  const ids = new Set<EntityId>()
  from.forEach((l) => ids.add(l.toId))
  to.forEach((l) => ids.add(l.fromId))
  return [...ids]
}

/** Add all entities linked to this one to the board (if not already on board), with layout-friendly positions. */
export async function addLinkedToBoard(entityId: EntityId): Promise<number> {
  const linkedIds = await getLinkedEntityIds(entityId)
  const boardNodes = await db.boardNodes.toArray()
  const onBoard = new Set(boardNodes.map((b) => b.entityId))
  const toAdd = linkedIds.filter((id) => !onBoard.has(id))
  let added = 0
  for (const id of toAdd) {
    const pos = getSmartPosition(boardNodes, [entityId, ...linkedIds.filter((x) => onBoard.has(x))])
    await addEntityToBoard(id, pos)
    boardNodes.push({ entityId: id, x: pos.x, y: pos.y, updatedAt: '' })
    onBoard.add(id)
    added++
  }
  return added
}

// ——— Clumps ———

export async function createClump(title: string, entityIds: EntityId[]): Promise<ClumpRecord> {
  const t = nowIso()
  const id = newId() as ClumpId
  const safeTitle = typeof title === 'string' ? title.trim() || 'Untitled clump' : 'Untitled clump'
  const safeIds = Array.isArray(entityIds) ? entityIds.filter((eid): eid is EntityId => typeof eid === 'string' && eid.length > 0) : []
  const record: ClumpRecord = { id, title: safeTitle, entityIds: safeIds, createdAt: t, updatedAt: t }
  await db.clumps.add(record)
  return record
}

export async function updateClump(clumpId: ClumpId, patch: { title?: string; entityIds?: EntityId[] }): Promise<void> {
  await db.clumps.update(clumpId, { ...patch, updatedAt: nowIso() })
}

export async function addEntityToClump(clumpId: ClumpId, entityId: EntityId): Promise<void> {
  const clump = await db.clumps.get(clumpId)
  if (!clump || clump.entityIds.includes(entityId)) return
  await db.clumps.update(clumpId, { entityIds: [...clump.entityIds, entityId], updatedAt: nowIso() })
}

export async function removeEntityFromClump(clumpId: ClumpId, entityId: EntityId): Promise<void> {
  const clump = await db.clumps.get(clumpId)
  if (!clump) return
  const next = clump.entityIds.filter((id) => id !== entityId)
  await db.clumps.update(clumpId, { entityIds: next, updatedAt: nowIso() })
}

export async function deleteClump(clumpId: ClumpId): Promise<void> {
  await db.clumps.delete(clumpId)
}

