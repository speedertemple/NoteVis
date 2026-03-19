import { supabase } from './supabase'
import { boardNodeToRow, clumpToRow, entityToRow, linkToRow } from './db'
import type { VisbaseExportV1 } from './export'

export interface ImportResult {
  entities: number
  links: number
  boardNodes: number
  clumps: number
}

/**
 * Merges a Visbase JSON export into Supabase.
 * Uses upsert semantics: existing records with the same ID are overwritten,
 * new records are inserted. Nothing is deleted.
 */
export async function importFromJson(data: VisbaseExportV1): Promise<ImportResult> {
  const result: ImportResult = { entities: 0, links: 0, boardNodes: 0, clumps: 0 }

  if (Array.isArray(data.entities) && data.entities.length > 0) {
    await supabase.from('entities').upsert(data.entities.map(entityToRow))
    result.entities = data.entities.length
  }
  if (Array.isArray(data.links) && data.links.length > 0) {
    await supabase.from('links').upsert(data.links.map(linkToRow), { onConflict: 'from_id,to_id', ignoreDuplicates: true })
    result.links = data.links.length
  }
  if (Array.isArray(data.boardNodes) && data.boardNodes.length > 0) {
    await supabase.from('board_nodes').upsert(data.boardNodes.map(boardNodeToRow))
    result.boardNodes = data.boardNodes.length
  }
  if (Array.isArray(data.clumps) && data.clumps.length > 0) {
    await supabase.from('clumps').upsert(data.clumps.map(clumpToRow))
    result.clumps = data.clumps.length
  }

  return result
}

/** Parse and validate raw text as a VisbaseExportV1. Throws a descriptive Error if invalid. */
export function parseImportFile(text: string): VisbaseExportV1 {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('File is not valid JSON.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Expected a JSON object at the top level.')
  }
  const obj = data as Record<string, unknown>
  if (obj.version !== 1) {
    throw new Error(
      `Unsupported export version: ${String(obj.version)}. This app only supports version 1 exports.`,
    )
  }
  if (!Array.isArray(obj.entities)) {
    throw new Error('Missing or invalid "entities" field — this doesn\'t look like a Visbase export.')
  }
  if (!Array.isArray(obj.links)) {
    throw new Error('Missing or invalid "links" field.')
  }
  return data as VisbaseExportV1
}
