import { supabase } from './supabase'
import { boardNodeToRow, clumpToRow, entityToRow, linkToRow, mapBoardNode, mapClump, mapLink } from './db'
import { newId, nowIso } from './ids'
import type { BoardNodeRecord, ClumpId, ClumpRecord, EntityDraft, EntityId, EntityRecord, LinkId, LinkRecord } from './types'

/** Normalize for flexible title matching: trim, lowercase, collapse spaces. */
function normalizeTitle(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Get all unique tags used across all entities (lowercased). */
export async function getGlobalTags(): Promise<string[]> {
  const { data } = await supabase.from('entities').select('tags')
  const all = ((data ?? []) as { tags: string[] }[])
    .flatMap((e) => e.tags ?? [])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  return [...new Set(all)].sort()
}

/**
 * Given some text (title + body) and a pool of known tag strings,
 * return which tags appear in the text (case-insensitive substring match).
 */
export function autoDetectTags(text: string, knownTags: string[]): string[] {
  if (!text || knownTags.length === 0) return []
  const lower = text.toLowerCase()
  return knownTags.filter((tag) => {
    const t = tag.trim().toLowerCase()
    return t.length > 0 && lower.includes(t)
  })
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

/** Create links from this entity to any entity whose title appears as [[Title]] in body. */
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

/** Pick a position for a new board card near linked entities (or board centroid). */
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
  const globalTags = await getGlobalTags()
  const text = `${draft.title} ${draft.body}`
  const detected = autoDetectTags(text, globalTags)
  const manual = (draft.tags ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  const tags = [...new Set([...manual, ...detected])]
  const entity: EntityRecord = {
    id: newId(),
    type: draft.type,
    title: draft.title.trim() || '(untitled)',
    body: draft.body ?? '',
    eventDate: draft.type === 'event' ? (draft.eventDate || undefined) : undefined,
    tags,
    createdAt: t,
    updatedAt: t,
  }
  await supabase.from('entities').insert(entityToRow(entity))
  return entity
}

export async function updateEntity(id: EntityId, patch: Partial<Omit<EntityRecord, 'id' | 'createdAt'>>): Promise<void> {
  const row: Record<string, unknown> = { updated_at: nowIso() }
  if ('type' in patch) row.type = patch.type
  if ('title' in patch) row.title = patch.title
  if ('body' in patch) row.body = patch.body
  if ('eventDate' in patch) row.event_date = patch.eventDate ?? null
  if ('tags' in patch) row.tags = patch.tags
  await supabase.from('entities').update(row).eq('id', id)
}

export async function deleteEntity(id: EntityId): Promise<void> {
  // ON DELETE CASCADE handles links, board_nodes, and ladder_orders automatically
  await supabase.from('entities').delete().eq('id', id)
}

export async function createLink(fromId: EntityId, toId: EntityId): Promise<LinkRecord> {
  if (fromId === toId) throw new Error('Cannot link an entity to itself.')

  // Check if link already exists in either direction
  const { data: existing } = await supabase
    .from('links')
    .select('*')
    .eq('from_id', fromId)
    .eq('to_id', toId)
    .maybeSingle()

  if (existing) return mapLink(existing as Record<string, unknown>)

  const link: LinkRecord = {
    id: newId() as LinkId,
    fromId,
    toId,
    createdAt: nowIso(),
  }
  await supabase.from('links').insert(linkToRow(link))
  return link
}

export async function deleteLink(linkId: LinkId): Promise<void> {
  await supabase.from('links').delete().eq('id', linkId)
}

export async function flipLink(linkId: LinkId): Promise<void> {
  const { data } = await supabase.from('links').select('*').eq('id', linkId).maybeSingle()
  if (!data) return
  const link = mapLink(data as Record<string, unknown>)
  await supabase.from('links').delete().eq('id', linkId)
  // Insert reversed link — if a link in that direction already exists, silently ignore
  await supabase.from('links').upsert(
    { id: newId(), from_id: link.toId, to_id: link.fromId, created_at: nowIso() },
    { onConflict: 'from_id,to_id', ignoreDuplicates: true },
  )
}

export async function addEntityToBoard(entityId: EntityId, position?: { x: number; y: number }): Promise<BoardNodeRecord> {
  const record: BoardNodeRecord = {
    entityId,
    x: position?.x ?? Math.round((Math.random() - 0.5) * 300),
    y: position?.y ?? Math.round((Math.random() - 0.5) * 200),
    updatedAt: nowIso(),
  }
  await supabase.from('board_nodes').upsert(boardNodeToRow(record))
  await addEntityToClumpsByLink(entityId)
  return record
}

/** If this entity is linked to any entity in a clump, add it to that clump. */
async function addEntityToClumpsByLink(entityId: EntityId): Promise<void> {
  const linkedIds = await getLinkedEntityIds(entityId)
  if (linkedIds.length === 0) return
  const linkedSet = new Set(linkedIds)
  const { data: clumpsData } = await supabase.from('clumps').select('*')
  const clumps = ((clumpsData ?? []) as Record<string, unknown>[]).map(mapClump)
  const now = nowIso()
  for (const clump of clumps) {
    const hasLink = clump.entityIds.some((id) => linkedSet.has(id))
    if (hasLink && !clump.entityIds.includes(entityId)) {
      await supabase
        .from('clumps')
        .update({ entity_ids: [...clump.entityIds, entityId], updated_at: now })
        .eq('id', clump.id)
    }
  }
}

/** Add entity to board at a position near any linked entities already on the board. */
export async function addEntityToBoardSmart(entityId: EntityId): Promise<BoardNodeRecord> {
  const linkedIds = await getLinkedEntityIds(entityId)
  const { data: bns } = await supabase.from('board_nodes').select('*')
  const boardNodes = ((bns ?? []) as Record<string, unknown>[]).map(mapBoardNode)
  const position = getSmartPosition(boardNodes, linkedIds)
  return addEntityToBoard(entityId, position)
}

export async function updateBoardPosition(entityId: EntityId, x: number, y: number): Promise<void> {
  await supabase.from('board_nodes').upsert({ entity_id: entityId, x, y, updated_at: nowIso() })
}

export async function removeEntityFromBoard(entityId: EntityId): Promise<void> {
  await supabase.from('board_nodes').delete().eq('entity_id', entityId)
}

/** Run clump-aware layout and persist all board positions. */
export async function runBoardLayout(): Promise<void> {
  const { computeClumpLayout } = await import('./boardLayout')
  const { data: bns } = await supabase.from('board_nodes').select('*')
  const boardNodes = ((bns ?? []) as Record<string, unknown>[]).map(mapBoardNode)
  const { data: lnks } = await supabase.from('links').select('*')
  const links = ((lnks ?? []) as Record<string, unknown>[]).map(mapLink)
  const { data: clumpsData } = await supabase.from('clumps').select('*')
  const clumps = ((clumpsData ?? []) as Record<string, unknown>[]).map(mapClump)
  const positions = computeClumpLayout(boardNodes, clumps, links)
  const updatedAt = nowIso()
  const rows = boardNodes.map((node) => {
    const pos = positions.get(node.entityId)
    return boardNodeToRow({ ...node, x: pos?.x ?? node.x, y: pos?.y ?? node.y, updatedAt })
  })
  if (rows.length > 0) {
    await supabase.from('board_nodes').upsert(rows)
  }
}

/** Get all entity ids linked to this one (outgoing + incoming). */
export async function getLinkedEntityIds(entityId: EntityId): Promise<EntityId[]> {
  const { data } = await supabase
    .from('links')
    .select('from_id, to_id')
    .or(`from_id.eq.${entityId},to_id.eq.${entityId}`)
  const ids = new Set<EntityId>()
  for (const row of (data ?? []) as { from_id: string; to_id: string }[]) {
    if (row.from_id !== entityId) ids.add(row.from_id)
    if (row.to_id !== entityId) ids.add(row.to_id)
  }
  return [...ids]
}

/** Add all entities linked to this one to the board, with smart positions. */
export async function addLinkedToBoard(entityId: EntityId): Promise<number> {
  const linkedIds = await getLinkedEntityIds(entityId)
  const { data: bns } = await supabase.from('board_nodes').select('*')
  const boardNodes = ((bns ?? []) as Record<string, unknown>[]).map(mapBoardNode)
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

// ─── Clumps ──────────────────────────────────────────────────────────────────

export async function createClump(title: string, entityIds: EntityId[]): Promise<ClumpRecord> {
  const t = nowIso()
  const safeTitle = typeof title === 'string' ? title.trim() || 'Untitled clump' : 'Untitled clump'
  const safeIds = Array.isArray(entityIds)
    ? entityIds.filter((eid): eid is EntityId => typeof eid === 'string' && eid.length > 0)
    : []
  const record: ClumpRecord = {
    id: newId() as ClumpId,
    title: safeTitle,
    entityIds: safeIds,
    createdAt: t,
    updatedAt: t,
  }
  await supabase.from('clumps').insert(clumpToRow(record))
  return record
}

export async function updateClump(clumpId: ClumpId, patch: { title?: string; entityIds?: EntityId[] }): Promise<void> {
  const row: Record<string, unknown> = { updated_at: nowIso() }
  if ('title' in patch) row.title = patch.title
  if ('entityIds' in patch) row.entity_ids = patch.entityIds
  await supabase.from('clumps').update(row).eq('id', clumpId)
}

export async function addEntityToClump(clumpId: ClumpId, entityId: EntityId): Promise<void> {
  const { data } = await supabase.from('clumps').select('*').eq('id', clumpId).maybeSingle()
  if (!data) return
  const clump = mapClump(data as Record<string, unknown>)
  if (clump.entityIds.includes(entityId)) return
  await supabase
    .from('clumps')
    .update({ entity_ids: [...clump.entityIds, entityId], updated_at: nowIso() })
    .eq('id', clumpId)
}

export async function removeEntityFromClump(clumpId: ClumpId, entityId: EntityId): Promise<void> {
  const { data } = await supabase.from('clumps').select('*').eq('id', clumpId).maybeSingle()
  if (!data) return
  const clump = mapClump(data as Record<string, unknown>)
  await supabase
    .from('clumps')
    .update({ entity_ids: clump.entityIds.filter((id) => id !== entityId), updated_at: nowIso() })
    .eq('id', clumpId)
}

export async function deleteClump(clumpId: ClumpId): Promise<void> {
  await supabase.from('clumps').delete().eq('id', clumpId)
}

/**
 * Auto-organize: groups board entities by shared tag, creates or updates
 * a clump per tag (named after the tag), then runs layout.
 * Returns counts of clumps created and updated.
 */
export async function autoOrganizeBoard(): Promise<{ created: number; updated: number }> {
  const { data: bns } = await supabase.from('board_nodes').select('*')
  const boardNodes = ((bns ?? []) as Record<string, unknown>[]).map(mapBoardNode)
  const boardEntityIds = new Set(boardNodes.map((b) => b.entityId))
  if (boardEntityIds.size === 0) return { created: 0, updated: 0 }

  const { data: entitiesData } = await supabase
    .from('entities')
    .select('id, tags')
    .in('id', [...boardEntityIds])
  const boardEntities = (entitiesData ?? []) as { id: string; tags: string[] }[]

  // Group entity ids by tag
  const tagToIds = new Map<string, EntityId[]>()
  for (const e of boardEntities) {
    for (const tag of e.tags ?? []) {
      const t = tag.trim()
      if (!t) continue
      if (!tagToIds.has(t)) tagToIds.set(t, [])
      tagToIds.get(t)!.push(e.id as EntityId)
    }
  }

  const { data: clumpsData } = await supabase.from('clumps').select('*')
  const existingClumps = ((clumpsData ?? []) as Record<string, unknown>[]).map(mapClump)

  let created = 0
  let updated = 0
  const now = nowIso()

  for (const [tag, ids] of tagToIds) {
    if (ids.length < 2) continue
    const title = tag.charAt(0).toUpperCase() + tag.slice(1)
    const existing = existingClumps.find((c) => c.title.toLowerCase() === tag.toLowerCase())

    if (existing) {
      const existingSet = new Set(existing.entityIds)
      const newIds = ids.filter((id) => !existingSet.has(id))
      if (newIds.length > 0) {
        await supabase
          .from('clumps')
          .update({ entity_ids: [...existing.entityIds, ...newIds], updated_at: now })
          .eq('id', existing.id)
        updated++
      }
    } else {
      await createClump(title, ids)
      created++
    }
  }

  await runBoardLayout()
  return { created, updated }
}
