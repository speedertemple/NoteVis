import Dexie, { type Table } from 'dexie'
import type { BoardNodeRecord, ClumpRecord, EntityRecord, LinkRecord } from './types'

export class VisbaseDB extends Dexie {
  entities!: Table<EntityRecord, string>
  links!: Table<LinkRecord, string>
  boardNodes!: Table<BoardNodeRecord, string>
  clumps!: Table<ClumpRecord, string>

  constructor() {
    super('visbase')
    this.version(1).stores({
      entities: '&id, type, title, updatedAt',
      links: '&id, fromId, toId, [fromId+toId], createdAt',
      boardNodes: '&entityId, updatedAt',
    })
    this.version(2).stores({
      entities: '&id, type, title, updatedAt',
      links: '&id, fromId, toId, [fromId+toId], createdAt',
      boardNodes: '&entityId, updatedAt',
      clumps: '&id, updatedAt',
    })
  }
}

export const db = new VisbaseDB()

