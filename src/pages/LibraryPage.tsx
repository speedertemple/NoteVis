import { useRef, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAppData } from '../lib/db'
import type { EntityRecord, EntityType } from '../lib/types'
import { addEntityToBoardSmart, createEntity, createLinksFromBody, removeEntityFromBoard } from '../lib/actions'
import { downloadJson, type VisbaseExportV1 } from '../lib/export'
import { importFromJson, parseImportFile } from '../lib/import'
import { EntityBadge } from '../components/EntityBadge'
import { EntityEditor } from '../components/EntityEditor'
import { Input } from '../components/ui/Input'

type SortKey = 'updatedAt' | 'title' | 'links'

function matchesQuery(e: EntityRecord, q: string) {
  if (!q.trim()) return true
  const s = q.trim().toLowerCase()
  return (
    e.title.toLowerCase().includes(s) ||
    e.body.toLowerCase().includes(s) ||
    (e.eventDate ?? '').toLowerCase().includes(s)
  )
}

export function LibraryPage() {
  const navigate = useNavigate()
  const { entities, links, boardNodes, clumps } = useAppData()

  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState<EntityType | 'all'>('all')
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<SortKey>('updatedAt')
  const [creating, setCreating] = useState(false)
  const [importStatus, setImportStatus] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const boardEntityIds = useMemo(() => new Set(boardNodes.map((b) => b.entityId)), [boardNodes])
  const pinnedEntities = useMemo(
    () => entities.filter((e) => boardEntityIds.has(e.id)),
    [entities, boardEntityIds],
  )

  const allTags = useMemo(() => {
    const set = new Set<string>()
    for (const e of entities) for (const t of e.tags ?? []) if (t.trim()) set.add(t.trim())
    return [...set].sort()
  }, [entities])

  // Link count per entity (both incoming + outgoing)
  const linkCountById = useMemo(() => {
    const map = new Map<string, number>()
    for (const l of links) {
      map.set(l.fromId, (map.get(l.fromId) ?? 0) + 1)
      map.set(l.toId, (map.get(l.toId) ?? 0) + 1)
    }
    return map
  }, [links])

  const filtered = useMemo(() => {
    let list = typeFilter === 'all' ? entities : entities.filter((e) => e.type === typeFilter)
    if (tagFilter) list = list.filter((e) => (e.tags ?? []).includes(tagFilter))
    list = list.filter((e) => matchesQuery(e, q))
    return list.sort((a, b) => {
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '')
      if (sortBy === 'links')
        return (linkCountById.get(b.id) ?? 0) - (linkCountById.get(a.id) ?? 0)
      return b.updatedAt.localeCompare(a.updatedAt)
    })
  }, [entities, typeFilter, tagFilter, q, sortBy, linkCountById])

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const data = parseImportFile(text)
      const result = await importFromJson(data)
      const parts = [
        result.entities > 0 && `${result.entities} item${result.entities !== 1 ? 's' : ''}`,
        result.links > 0 && `${result.links} link${result.links !== 1 ? 's' : ''}`,
        result.clumps > 0 && `${result.clumps} clump${result.clumps !== 1 ? 's' : ''}`,
      ].filter(Boolean)
      setImportStatus(`Imported ${parts.join(', ')}`)
      setTimeout(() => setImportStatus(null), 4000)
    } catch (err) {
      window.alert(`Import failed: ${(err as Error).message}`)
    } finally {
      e.target.value = ''
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* Search — top, centered */}
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-xl font-semibold text-zinc-100">Library</h1>
        <div className="w-full max-w-md">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search notes, people, events…"
            className="text-center"
            autoFocus
          />
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {(['all', 'note', 'person', 'event'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={
                typeFilter === t
                  ? 'rounded-full bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-300'
                  : 'rounded-full px-3 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-300'
              }
            >
              {t === 'all' ? `All (${entities.length})` : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        {allTags.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                className={
                  tagFilter === tag
                    ? 'rounded-full bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-500/40'
                    : 'rounded-full px-3 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-300'
                }
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pinned cards — boxes */}
      {pinnedEntities.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-medium text-zinc-500">On board</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pinnedEntities.map((e) => (
              <Link
                key={e.id}
                to={`/entity/${e.id}`}
                className="group flex flex-col rounded-xl border border-white/10 bg-zinc-800/80 p-3 shadow-sm transition hover:border-white/20 hover:bg-zinc-800"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <EntityBadge type={e.type} />
                  <button
                    type="button"
                    className="rounded p-1 text-zinc-500 opacity-0 transition hover:bg-white/10 hover:text-zinc-300 group-hover:opacity-100"
                    onClick={(ev) => {
                      ev.preventDefault()
                      removeEntityFromBoard(e.id)
                    }}
                    title="Remove from board"
                    aria-label={`Remove ${e.title || 'this'} from board`}
                  >
                    <span className="text-xs" aria-hidden>✕</span>
                  </button>
                </div>
                <span className="line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-amber-400">
                  {e.title || '(untitled)'}
                </span>
                {e.type === 'event' && e.eventDate && (
                  <span className="mt-1 text-xs text-zinc-500">{e.eventDate}</span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Results list */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium text-zinc-500">
              {q.trim() || typeFilter !== 'all' || tagFilter ? `Results (${filtered.length})` : 'All'}
            </h2>
            {/* Sort selector */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded bg-transparent py-0 pl-1 pr-5 text-xs text-zinc-600 focus:outline-none hover:text-zinc-400 cursor-pointer appearance-none"
              title="Sort order"
            >
              <option value="updatedAt">Recent</option>
              <option value="title">A–Z</option>
              <option value="links">Most linked</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            {importStatus && (
              <span className="text-xs text-emerald-400">{importStatus}</span>
            )}
            <button
              type="button"
              className="text-xs font-medium text-amber-400/90 hover:text-amber-400"
              onClick={() => setCreating(true)}
            >
              + New
            </button>
            <button
              type="button"
              className="text-xs font-medium text-zinc-500 hover:text-zinc-400"
              title="Import a Visbase JSON export (merges with existing data)"
              onClick={() => fileInputRef.current?.click()}
            >
              Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImport}
            />
            <button
              type="button"
              className="text-xs font-medium text-zinc-500 hover:text-zinc-400"
              title="Export all notes, links, board state, and clumps to a JSON file"
              onClick={() => {
                const payload: VisbaseExportV1 = {
                  version: 1,
                  exportedAt: new Date().toISOString(),
                  entities,
                  links,
                  boardNodes,
                  clumps,
                }
                downloadJson(`visbase-export-${payload.exportedAt.slice(0, 10)}.json`, payload)
              }}
            >
              Export
            </button>
          </div>
        </div>

        {creating ? (
          <EntityEditor
            mode="create"
            onCancel={() => setCreating(false)}
            onSave={async (draft) => {
              const e = await createEntity(draft)
              await createLinksFromBody(e.id, draft.body, [...entities, e])
              setCreating(false)
              navigate(`/entity/${e.id}`)
            }}
            allEntities={entities}
          />
        ) : (
          <ul className="space-y-1">
            {filtered.map((e) => {
              const count = linkCountById.get(e.id) ?? 0
              return (
                <li key={e.id}>
                  <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 transition hover:bg-white/5">
                    <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/entity/${e.id}`}
                        className="min-w-0 shrink truncate text-sm font-medium text-zinc-200 hover:text-amber-400 hover:underline"
                      >
                        <span className="mr-2 inline-flex">
                          <EntityBadge type={e.type} />
                        </span>
                        {e.title || '(untitled)'}
                        {e.type === 'event' && e.eventDate ? (
                          <span className="ml-2 text-zinc-500">{e.eventDate}</span>
                        ) : null}
                      </Link>
                      {(e.tags ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {(e.tags ?? []).map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                                tagFilter === tag
                                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                                  : 'bg-white/[0.06] text-zinc-500 hover:bg-white/10 hover:text-zinc-300'
                              }`}
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {count > 0 && (
                        <span className="text-[11px] font-medium text-zinc-600" title={`${count} link${count !== 1 ? 's' : ''}`}>
                          {count}
                        </span>
                      )}
                      {!boardEntityIds.has(e.id) && (
                        <button
                          type="button"
                          className="rounded px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-white/10 hover:text-zinc-300"
                          onClick={async () => {
                            await addEntityToBoardSmart(e.id)
                            navigate('/')
                          }}
                          title="Pin to board"
                        >
                          Pin
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}

            {filtered.length === 0 && entities.length === 0 && (
              <li className="py-10">
                <div className="mx-auto max-w-sm text-center">
                  <p className="mb-1 text-sm font-semibold text-zinc-300">Your library is empty</p>
                  <p className="mb-5 text-xs text-zinc-500">
                    Create your first note to start building your knowledge base.
                  </p>
                  <ol className="space-y-1.5 text-left text-xs text-zinc-500">
                    <li>1. Click <strong className="text-zinc-400">+ New</strong> to create a note, person, or event</li>
                    <li>2. Use <code className="rounded bg-zinc-800 px-1 font-mono text-zinc-400">{'[[Title]]'}</code> in the body to link notes</li>
                    <li>3. Pin items to the <strong className="text-zinc-400">Board</strong> to see connections visually</li>
                    <li>4. Group cards into <strong className="text-zinc-400">Clumps</strong> on the Board</li>
                  </ol>
                </div>
              </li>
            )}
            {filtered.length === 0 && entities.length > 0 && (
              <li className="py-12 text-center text-sm text-zinc-500">
                No matches. Try a different search or filter.
              </li>
            )}
          </ul>
        )}
      </section>
    </div>
  )
}
