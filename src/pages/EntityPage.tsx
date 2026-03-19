import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAppData } from '../lib/db'
import type { EntityId, EntityRecord, EntityType } from '../lib/types'
import { addEntityToBoardSmart, addLinkedToBoard, autoDetectTags, createLink, createLinksFromBody, deleteEntity, deleteLink, getGlobalTags, runBoardLayout, updateEntity } from '../lib/actions'
import { EntityBadge } from '../components/EntityBadge'
import { RenderedBody } from '../components/RenderedBody'
import { EntityLinker } from '../components/EntityLinker'
import { ConnectionLadder } from '../components/ConnectionLadder'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'

export function EntityPage() {
  const params = useParams()
  const id = (params.id ?? '') as EntityId
  const navigate = useNavigate()

  const { entities: allEntities, links: allLinks, loading } = useAppData()
  const entity = loading ? undefined : (allEntities.find((e) => e.id === id) ?? null)

  const [editing, setEditing] = useState(false)
  const [showAddRef, setShowAddRef] = useState(false)
  const [showActions, setShowActions] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [copied, setCopied] = useState(false)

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

  async function saveDraft(draft: { type: EntityType; title: string; body: string; eventDate?: string; tags?: string[] }) {
    const globalTags = await getGlobalTags()
    const text = `${draft.title} ${draft.body}`
    const detected = autoDetectTags(text, globalTags)
    const manual = (draft.tags ?? entity?.tags ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)
    const tags = [...new Set([...manual, ...detected])]
    await updateEntity(entityId, {
      type: draft.type,
      title: draft.title.trim() || '(untitled)',
      body: draft.body,
      eventDate: draft.type === 'event' ? draft.eventDate : undefined,
      tags,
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
          <span className="text-zinc-600" aria-hidden>·</span>
          <button
            type="button"
            className="rounded px-1.5 py-0.5 font-mono text-xs text-zinc-600 hover:bg-white/5 hover:text-zinc-300 transition"
            title="Copy [[link syntax]] to paste into another note's body"
            onClick={async () => {
              await navigator.clipboard.writeText(`[[${entity.title}]]`)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? '✓ copied' : '[[copy link]]'}
          </button>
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

          {showAddRef ? (
            <div className="mb-6">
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
          ) : null}

          <ConnectionLadder
            centerId={entityId}
            allEntities={allEntities}
            allLinks={allLinks}
            onRemoveLink={(linkId) => deleteLink(linkId)}
            onAddReference={() => setShowAddRef(true)}
          />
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
  onSave: (draft: { type: EntityType; title: string; body: string; eventDate?: string; tags?: string[] }) => Promise<void>
  onCancel: () => void
}) {
  const { entity, allEntities, onSave, onCancel } = props
  const [type, setType] = useState<EntityType>(entity.type)
  const [title, setTitle] = useState(entity.title)
  const [body, setBody] = useState(entity.body)
  const [eventDate, setEventDate] = useState(entity.eventDate ?? '')
  const [tags, setTags] = useState<string[]>(entity.tags ?? [])
  const [tagInput, setTagInput] = useState('')
  const [saving, setSaving] = useState(false)

  const isEvent = type === 'event'
  const canSave = title.trim().length > 0 || body.trim().length > 0

  // Global tag pool from other entities
  const globalTags = useMemo(() => {
    const all = allEntities
      .filter((e) => e.id !== entity.id)
      .flatMap((e) => e.tags ?? [])
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
    return [...new Set(all)].sort()
  }, [allEntities, entity.id])

  // Auto-suggestions: tags that appear in current text but aren't added yet
  const autoSuggestions = useMemo(() => {
    return autoDetectTags(`${title} ${body}`, globalTags).filter((t) => !tags.includes(t))
  }, [title, body, globalTags, tags])

  function addTag(raw: string) {
    const t = raw.trim().toLowerCase()
    if (t && !tags.includes(t)) setTags((prev) => [...prev, t])
  }

  async function handleSubmit() {
    if (!canSave) return
    setSaving(true)
    try {
      await onSave({
        type,
        title: title.trim(),
        body,
        eventDate: isEvent ? eventDate || undefined : undefined,
        tags,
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

      {/* Tags */}
      <div className="rounded-xl border border-white/10 bg-zinc-800/60 p-3">
        <div className="text-xs font-semibold text-zinc-400 mb-2">Tags</div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full bg-zinc-700 px-2 py-0.5 text-xs text-zinc-200">
              {t}
              <button type="button" className="text-zinc-400 hover:text-zinc-100 leading-none" onClick={() => setTags((prev) => prev.filter((x) => x !== t))}>×</button>
            </span>
          ))}
          {autoSuggestions.map((t) => (
            <button
              key={t}
              type="button"
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-500 px-2 py-0.5 text-xs text-zinc-400 hover:border-zinc-300 hover:text-zinc-200"
              title="Auto-detected — click to add"
              onClick={() => addTag(t)}
            >
              + {t}
            </button>
          ))}
          {tags.length === 0 && autoSuggestions.length === 0 && (
            <span className="text-xs text-zinc-600">No tags yet</span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault()
                addTag(tagInput)
                setTagInput('')
              }
            }}
            placeholder="Add a tag and press Enter…"
            className="flex-1 rounded-lg bg-zinc-700/60 px-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none focus:ring-1 focus:ring-white/20"
          />
          <button
            type="button"
            className="rounded-lg bg-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-600"
            onClick={() => { addTag(tagInput); setTagInput('') }}
          >
            Add
          </button>
        </div>
      </div>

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
