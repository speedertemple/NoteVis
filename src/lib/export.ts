import type { BoardNodeRecord, ClumpRecord, EntityRecord, LinkRecord } from './types'

export interface VisbaseExportV1 {
  version: 1
  exportedAt: string
  entities: EntityRecord[]
  links: LinkRecord[]
  boardNodes: BoardNodeRecord[]
  clumps: ClumpRecord[]
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

