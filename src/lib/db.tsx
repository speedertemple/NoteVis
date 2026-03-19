import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from './supabase'
import type { BoardNodeRecord, ClumpRecord, EntityRecord, LinkRecord } from './types'

// ─── Row mappers (Postgres snake_case → TypeScript camelCase) ───────────────

export function mapEntity(row: Record<string, unknown>): EntityRecord {
  return {
    id: row.id as string,
    type: row.type as EntityRecord['type'],
    title: row.title as string,
    body: row.body as string,
    eventDate: (row.event_date as string | null) ?? undefined,
    tags: (row.tags as string[]) ?? [],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}

export function mapLink(row: Record<string, unknown>): LinkRecord {
  return {
    id: row.id as string,
    fromId: row.from_id as string,
    toId: row.to_id as string,
    createdAt: row.created_at as string,
  }
}

export function mapBoardNode(row: Record<string, unknown>): BoardNodeRecord {
  return {
    entityId: row.entity_id as string,
    x: row.x as number,
    y: row.y as number,
    updatedAt: row.updated_at as string,
  }
}

export function mapClump(row: Record<string, unknown>): ClumpRecord {
  return {
    id: row.id as string,
    title: row.title as string,
    entityIds: (row.entity_ids as string[]) ?? [],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}

// ─── Row converters (TypeScript camelCase → Postgres snake_case) ─────────────

export function entityToRow(e: EntityRecord) {
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    body: e.body,
    event_date: e.eventDate ?? null,
    tags: e.tags,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  }
}

export function linkToRow(l: LinkRecord) {
  return {
    id: l.id,
    from_id: l.fromId,
    to_id: l.toId,
    created_at: l.createdAt,
  }
}

export function boardNodeToRow(b: BoardNodeRecord) {
  return {
    entity_id: b.entityId,
    x: b.x,
    y: b.y,
    updated_at: b.updatedAt,
  }
}

export function clumpToRow(c: ClumpRecord) {
  return {
    id: c.id,
    title: c.title,
    entity_ids: c.entityIds,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  }
}

// ─── DataProvider context ────────────────────────────────────────────────────

interface AppData {
  entities: EntityRecord[]
  links: LinkRecord[]
  boardNodes: BoardNodeRecord[]
  clumps: ClumpRecord[]
  loading: boolean
}

const DataContext = createContext<AppData>({
  entities: [],
  links: [],
  boardNodes: [],
  clumps: [],
  loading: true,
})

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>({
    entities: [],
    links: [],
    boardNodes: [],
    clumps: [],
    loading: true,
  })

  async function fetchAll() {
    const [{ data: ents }, { data: lnks }, { data: bns }, { data: clps }] = await Promise.all([
      supabase.from('entities').select('*'),
      supabase.from('links').select('*'),
      supabase.from('board_nodes').select('*'),
      supabase.from('clumps').select('*'),
    ])
    setData({
      entities: ((ents ?? []) as Record<string, unknown>[]).map(mapEntity),
      links: ((lnks ?? []) as Record<string, unknown>[]).map(mapLink),
      boardNodes: ((bns ?? []) as Record<string, unknown>[]).map(mapBoardNode),
      clumps: ((clps ?? []) as Record<string, unknown>[]).map(mapClump),
      loading: false,
    })
  }

  useEffect(() => {
    fetchAll()
    const channel = supabase
      .channel('db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'entities' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'links' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'board_nodes' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clumps' }, fetchAll)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  return <DataContext.Provider value={data}>{children}</DataContext.Provider>
}

export function useAppData(): AppData {
  return useContext(DataContext)
}
