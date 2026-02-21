import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import type { EntityRecord, EntityType } from '../lib/types'
import { addEntityToBoardSmart, createEntity, createLinksFromBody, removeEntityFromBoard } from '../lib/actions'
import { downloadJson, type VisbaseExportV1 } from '../lib/export'
import { EntityBadge } from '../components/EntityBadge'
import { EntityEditor } from '../components/EntityEditor'
import { Input } from '../components/ui/Input'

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
  const entities = useLiveQuery(() => db.entities.toArray(), []) ?? []
  const links = useLiveQuery(() => db.links.toArray(), []) ?? []
  const boardNodes = useLiveQuery(() => db.boardNodes.toArray(), []) ?? []
  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState<EntityType | 'all'>('all')
  const [creating, setCreating] = useState(false)

  const boardEntityIds = useMemo(() => new Set(boardNodes.map((b) => b.entityId)), [boardNodes])
  const pinnedEntities = useMemo(
    () => entities.filter((e) => boardEntityIds.has(e.id)),
    [entities, boardEntityIds],
  )

  const filtered = useMemo(() => {
    const byType = typeFilter === 'all' ? entities : entities.filter((e) => e.type === typeFilter)
    const byQuery = byType.filter((e) => matchesQuery(e, q))
    return byQuery.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }, [entities, typeFilter, q])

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
              {t === 'all' ? 'All' : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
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

      {/* Results list — simple */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-zinc-500">
            {q.trim() || typeFilter !== 'all' ? 'Results' : 'All'}
          </h2>
          <div className="flex items-center gap-2">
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
              onClick={() => {
                const payload: VisbaseExportV1 = {
                  version: 1,
                  exportedAt: new Date().toISOString(),
                  entities,
                  links,
                  boardNodes,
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
            {filtered.map((e) => (
              <li key={e.id}>
                <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 transition hover:bg-white/5">
                  <Link
                    to={`/entity/${e.id}`}
                    className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-200 hover:text-amber-400 hover:underline"
                  >
                    <span className="mr-2 inline-flex">
                      <EntityBadge type={e.type} />
                    </span>
                    {e.title || '(untitled)'}
                    {e.type === 'event' && e.eventDate ? (
                      <span className="ml-2 text-zinc-500">{e.eventDate}</span>
                    ) : null}
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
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
            ))}
            {filtered.length === 0 && (
              <li className="py-12 text-center text-sm text-zinc-500">
                {entities.length === 0
                  ? 'No notes yet. Click “+ New” to create one.'
                  : 'No matches. Try a different search or type.'}
              </li>
            )}
          </ul>
        )}
      </section>
    </div>
  )
}
