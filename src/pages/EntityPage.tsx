import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import type { EntityId, EntityRecord, EntityType } from '../lib/types'
import { addEntityToBoardSmart, addLinkedToBoard, createLink, createLinksFromBody, deleteEntity, deleteLink, runBoardLayout, updateEntity } from '../lib/actions'
import { EntityBadge } from '../components/EntityBadge'
import { RenderedBody } from '../components/RenderedBody'
import { EntityLinker } from '../components/EntityLinker'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'

export function EntityPage() {
  const params = useParams()
  const id = (params.id ?? '') as EntityId
  const navigate = useNavigate()

  const entity = useLiveQuery(() => db.entities.get(id), [id])
  const allEntities = useLiveQuery(() => db.entities.toArray(), []) ?? []
  const outgoing = useLiveQuery(() => db.links.where('fromId').equals(id).toArray(), [id]) ?? []
  const incoming = useLiveQuery(() => db.links.where('toId').equals(id).toArray(), [id]) ?? []

  const [editing, setEditing] = useState(false)
  const [showAddRef, setShowAddRef] = useState(false)
  const [showActions, setShowActions] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const entityById = useMemo(() => new Map(allEntities.map((e) => [e.id, e] as const)), [allEntities])
  const outgoingResolved = outgoing.map((l) => ({ link: l, to: entityById.get(l.toId) }))
  const incomingResolved = incoming.map((l) => ({ link: l, from: entityById.get(l.fromId) }))

  useEffect(() => {
    if (!showActions) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowActions(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showActions])

  if (entity === undefined) {
    return (
      <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-6 text-sm text-zinc-400">
        Loading…
      </div>
    )
  }

  if (!entity) {
    return (
      <div className="grid gap-3">
        <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-6 text-sm text-zinc-400">
          Entity not found.
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate('/')}>Back to board</Button>
          <Button variant="secondary" onClick={() => navigate('/library')}>Library</Button>
        </div>
      </div>
    )
  }

  const entityId = entity.id

  async function saveDraft(draft: { type: EntityType; title: string; body: string; eventDate?: string }) {
    await updateEntity(entityId, {
      type: draft.type,
      title: draft.title.trim() || '(untitled)',
      body: draft.body,
      eventDate: draft.type === 'event' ? draft.eventDate : undefined,
    })
    await createLinksFromBody(entityId, draft.body, allEntities)
    setEditing(false)
  }

  return (
    <article className="mx-auto min-h-0 max-w-2xl pb-8">
      {/* Minimal header: back, badge, actions */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/"
            className="text-sm font-medium text-zinc-500 hover:text-amber-400 transition"
          >
            ← Board
          </Link>
          <span className="text-zinc-600" aria-hidden>·</span>
          <EntityBadge type={entity.type} />
          {entity.type === 'event' && entity.eventDate ? (
            <>
              <span className="text-zinc-600" aria-hidden>·</span>
              <time className="text-sm text-zinc-500">{entity.eventDate}</time>
            </>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowActions((v) => !v)}
            className="rounded-lg border border-white/10 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition"
            aria-expanded={showActions}
            aria-haspopup="menu"
            aria-label="Open actions menu"
          >
            Actions
          </button>
          {showActions ? (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowActions(false)} aria-hidden />
              <div className="absolute right-0 top-full z-50 mt-1 min-w-[180px] rounded-xl border border-white/10 bg-zinc-800 py-1 shadow-xl">
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700"
                  onClick={async () => {
                    await addEntityToBoardSmart(entity.id)
                    navigate('/')
                    setShowActions(false)
                  }}
                >
                  Pin to board
                </button>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700"
                  onClick={async () => {
                    const added = await addLinkedToBoard(entity.id)
                    if (added > 0) await runBoardLayout()
                    navigate('/')
                    setShowActions(false)
                  }}
                >
                  Pin with linked
                </button>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700"
                  onClick={() => {
                    setEditing(true)
                    setShowActions(false)
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-red-950/50"
                  onClick={() => {
                    setShowDeleteConfirm(true)
                    setShowActions(false)
                  }}
                >
                  Delete
                </button>
              </div>
            </>
          ) : null}
        </div>
      </header>

      {editing ? (
        <EntityPageEditForm
          entity={entity}
          allEntities={allEntities}
          onSave={saveDraft}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          {/* Reading view: title + body */}
          <div className="mb-8">
            <h1 className="mb-1 text-2xl font-semibold tracking-tight text-zinc-100">
              {entity.title || '(untitled)'}
            </h1>
            <div className="mt-5 text-[15px] leading-relaxed">
              {entity.body ? (
                <RenderedBody
                  body={entity.body}
                  allEntities={allEntities}
                  currentEntityId={entityId}
                />
              ) : (
                <p className="text-zinc-500">No content yet. Use Actions → Edit to add some.</p>
              )}
            </div>
          </div>

          {/* Connections: References / Referenced by */}
          <section className="border-t border-white/10 pt-6">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Connections
            </h2>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-medium text-zinc-400">References</h3>
                <p className="mb-2 text-xs text-zinc-500">
                  Entities this one links to (from the text above or added manually).
                </p>
                <div className="space-y-1.5">
                  {outgoingResolved.map(({ link, to }) => (
                    <div
                      key={link.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-zinc-800/50 px-3 py-2"
                    >
                      <div className="min-w-0">
                        {to ? (
                          <Link
                            to={`/entity/${to.id}`}
                            className="text-sm font-medium text-amber-400 hover:text-amber-300 hover:underline"
                          >
                            {to.title}
                          </Link>
                        ) : (
                          <span className="text-sm text-zinc-500">(missing)</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="shrink-0 text-xs text-zinc-500 hover:text-red-400"
                        onClick={() => deleteLink(link.id)}
                        title="Remove reference"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {outgoingResolved.length === 0 && !showAddRef && (
                    <p className="text-xs text-zinc-500">None. Add references below or use [[Title]] in the body.</p>
                  )}
                </div>
                {showAddRef ? (
                  <div className="mt-2">
                    <EntityLinker
                      currentId={entity.id}
                      entities={allEntities}
                      onCreateLink={async (toId) => {
                        await createLink(entity.id, toId)
                        setShowAddRef(false)
                      }}
                    />
                    <button
                      type="button"
                      className="mt-1 text-xs text-zinc-500 hover:text-zinc-300"
                      onClick={() => setShowAddRef(false)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="mt-2 text-xs font-medium text-amber-400 hover:text-amber-300"
                    onClick={() => setShowAddRef(true)}
                  >
                    + Add reference
                  </button>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-medium text-zinc-400">Referenced by</h3>
                <p className="mb-2 text-xs text-zinc-500">
                  Other entities that link to this one.
                </p>
                <div className="space-y-1.5">
                  {incomingResolved.map(({ link, from }) => (
                    <div
                      key={link.id}
                      className="rounded-lg border border-white/5 bg-zinc-800/50 px-3 py-2"
                    >
                      {from ? (
                        <Link
                          to={`/entity/${from.id}`}
                          className="text-sm font-medium text-zinc-200 hover:text-amber-400 hover:underline"
                        >
                          {from.title}
                        </Link>
                      ) : (
                        <span className="text-sm text-zinc-500">(missing)</span>
                      )}
                    </div>
                  ))}
                  {incomingResolved.length === 0 && (
                    <p className="text-xs text-zinc-500">Nothing links here yet.</p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <Modal
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete this entity?"
      >
        <p className="mb-4 text-sm text-zinc-400">
          All links and its pin on the board will be removed. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setShowDeleteConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await deleteEntity(entity.id)
              setShowDeleteConfirm(false)
              navigate('/library')
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </article>
  )
}

function EntityPageEditForm(props: {
  entity: EntityRecord
  allEntities: EntityRecord[]
  onSave: (draft: { type: EntityType; title: string; body: string; eventDate?: string }) => Promise<void>
  onCancel: () => void
}) {
  const { entity, onSave, onCancel } = props
  const [type, setType] = useState<EntityType>(entity.type)
  const [title, setTitle] = useState(entity.title)
  const [body, setBody] = useState(entity.body)
  const [eventDate, setEventDate] = useState(entity.eventDate ?? '')
  const [saving, setSaving] = useState(false)

  const isEvent = type === 'event'
  const canSave = title.trim().length > 0 || body.trim().length > 0

  async function handleSubmit() {
    if (!canSave) return
    setSaving(true)
    try {
      await onSave({
        type,
        title: title.trim(),
        body,
        eventDate: isEvent ? eventDate || undefined : undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        handleSubmit()
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="text-xs font-semibold text-zinc-500">Type</span>
          <Select value={type} onChange={(e) => setType(e.target.value as EntityType)}>
            <option value="note">Note</option>
            <option value="person">Person</option>
            <option value="event">Event</option>
          </Select>
        </label>
        {isEvent ? (
          <label className="grid gap-1">
            <span className="text-xs font-semibold text-zinc-500">Date</span>
            <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </label>
        ) : null}
      </div>
      <label className="grid gap-1">
        <span className="text-xs font-semibold text-zinc-500">Title</span>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short label"
        />
      </label>
      <label className="grid gap-1">
        <span className="text-xs font-semibold text-zinc-500">Body</span>
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Use [[Entity Title]] to link to another note or person. Brackets are stored but hidden when reading."
          rows={10}
          className="min-h-[200px]"
        />
      </label>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!canSave || saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  )
}
