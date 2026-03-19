export type EntityType = 'note' | 'person' | 'event'

export type EntityId = string

export interface EntityRecord {
  id: EntityId
  type: EntityType
  title: string
  body: string
  eventDate?: string // ISO date string (YYYY-MM-DD) for events
  tags: string[]
  createdAt: string // ISO datetime
  updatedAt: string // ISO datetime
}

export type LinkId = string

export interface LinkRecord {
  id: LinkId
  fromId: EntityId
  toId: EntityId
  createdAt: string // ISO datetime
}

export interface BoardNodeRecord {
  entityId: EntityId
  x: number
  y: number
  updatedAt: string // ISO datetime
}

export interface EntityDraft {
  type: EntityType
  title: string
  body: string
  eventDate?: string
  tags?: string[]
}

export type ClumpId = string

export interface ClumpRecord {
  id: ClumpId
  title: string
  entityIds: EntityId[]
  createdAt: string
  updatedAt: string
}

export interface LadderOrderRecord {
  centerId: EntityId
  order: EntityId[]
  updatedAt: string
}

