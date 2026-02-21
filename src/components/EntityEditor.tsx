import { useMemo, useState } from 'react'
import type { EntityDraft, EntityId, EntityRecord, EntityType } from '../lib/types'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Select } from './ui/Select'
import { Textarea } from './ui/Textarea'

export function EntityEditor(props: {
  mode: 'create' | 'edit'
  initial?: EntityRecord
  onCancel: () => void
  onSave: (draft: EntityDraft) => Promise<void> | void
  /** When editing: other entities and callback to add a link. Enables right-click "Link to entity" in body. */
  allEntities?: EntityRecord[]
  onAddLink?: (toId: EntityId) => Promise<void>
}) {
  const initialType: EntityType = props.initial?.type ?? 'note'
  const [type, setType] = useState<EntityType>(initialType)
  const [title, setTitle] = useState<string>(props.initial?.title ?? '')
  const [body, setBody] = useState<string>(props.initial?.body ?? '')
  const [eventDate, setEventDate] = useState<string>(props.initial?.eventDate ?? '')
  const [saving, setSaving] = useState(false)
  const [showLinkPicker, setShowLinkPicker] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const isEvent = type === 'event'

  const linkTargets = useMemo(
    () =>
      props.allEntities && props.initial
        ? props.allEntities.filter((e) => e.id !== props.initial!.id).sort((a, b) => a.title.localeCompare(b.title))
        : props.allEntities
          ? [...props.allEntities].sort((a, b) => a.title.localeCompare(b.title))
          : [],
    [props.allEntities, props.initial],
  )

  const [linkPickerEntityId, setLinkPickerEntityId] = useState<string>('')

  const canSave = useMemo(() => title.trim().length > 0 || body.trim().length > 0, [title, body])

  async function submit() {
    if (!canSave) return
    setSaving(true)
    try {
      await props.onSave({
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
    <div className="rounded-2xl border border-white/10 bg-zinc-800/80 p-4 shadow-xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="text-sm font-semibold text-zinc-100">
          {props.mode === 'create' ? 'Create new' : 'Edit'} entity
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" onClick={props.onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="primary" disabled={!canSave || saving} onClick={submit}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="grid gap-1">
          <span className="text-xs font-semibold text-zinc-400">Type</span>
          <Select value={type} onChange={(e) => setType(e.target.value as EntityType)}>
            <option value="note">Note</option>
            <option value="person">Person</option>
            <option value="event">Event</option>
          </Select>
        </label>

        {isEvent ? (
          <label className="grid gap-1 md:col-span-2">
            <span className="text-xs font-semibold text-zinc-400">Event date (optional)</span>
            <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </label>
        ) : (
          <div className="md:col-span-2" />
        )}

        <label className="grid gap-1 md:col-span-3">
          <span className="text-xs font-semibold text-zinc-400">Title</span>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A short label you'll recognize…" />
        </label>

        <label className="grid gap-1 md:col-span-3">
          <span className="text-xs font-semibold text-zinc-400">Body</span>
          <div className="relative">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Notes and context. Type [[Entity Title]] to link, or use the “Add link” section below. When editing, right‑click here to link to another entity."
              rows={8}
              onContextMenu={(ev) => {
                if (props.onAddLink && props.initial) {
                  ev.preventDefault()
                  ev.stopPropagation()
                  setContextMenu({ x: ev.clientX, y: ev.clientY })
                }
              }}
            />
            {contextMenu ? (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} aria-hidden="true" />
                <div
                  className="fixed z-50 min-w-[180px] rounded-lg border border-white/10 bg-zinc-800 py-1 shadow-xl"
                  style={{ left: contextMenu.x, top: contextMenu.y }}
                >
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={linkTargets.length === 0}
                    onClick={() => {
                      setContextMenu(null)
                      if (linkTargets.length > 0) setShowLinkPicker(true)
                    }}
                  >
                    {linkTargets.length > 0 ? 'Link to entity…' : 'No other entities to link to'}
                  </button>
                </div>
              </>
            ) : null}
            {showLinkPicker && props.onAddLink ? (
              <div className="mt-2 rounded-xl border border-white/10 bg-zinc-800/90 p-2">
                <div className="mb-1.5 text-xs font-semibold text-zinc-400">Choose entity to link to</div>
                {linkTargets.length === 0 ? (
                  <p className="py-2 text-sm text-zinc-500">No other entities yet. Create another entity first.</p>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-0.5">
                    {linkTargets.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        className="w-full rounded-lg px-2 py-1.5 text-left text-sm text-zinc-200 hover:bg-zinc-700"
                        onClick={async () => {
                          await props.onAddLink!(e.id)
                          setShowLinkPicker(false)
                        }}
                      >
                        <span className="text-zinc-500">{e.type}</span> {e.title || '(untitled)'}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className="mt-2 text-xs text-zinc-500 hover:text-zinc-300"
                  onClick={() => setShowLinkPicker(false)}
                >
                  Cancel
                </button>
              </div>
            ) : null}
          </div>
        </label>

        {/* Visible "Add link" / tag section - works when editing (creates link) or when creating (inserts [[Title]] into body). */}
        <div className="md:col-span-3 rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
          <div className="text-xs font-semibold text-amber-200/90 mb-2">Add link (tag)</div>
          {props.mode === 'edit' && props.onAddLink && props.initial ? (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={linkPickerEntityId}
                onChange={(e) => setLinkPickerEntityId(e.target.value)}
                className="max-w-[200px]"
              >
                <option value="">Choose an entity to link to…</option>
                {linkTargets.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title || '(untitled)'} ({e.type})
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="primary"
                disabled={!linkPickerEntityId}
                onClick={async () => {
                  if (linkPickerEntityId && props.onAddLink) {
                    await props.onAddLink(linkPickerEntityId)
                    setLinkPickerEntityId('')
                  }
                }}
              >
                Add link
              </Button>
              <span className="text-xs text-zinc-500">Creates a link from this entity to the chosen one.</span>
            </div>
          ) : props.mode === 'create' && linkTargets.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                Type <code className="rounded bg-white/10 px-1">[[Entity Title]]</code> in the body to link when you save. Titles are matched flexibly (case and extra spaces ignored).
              </p>
              <p className="text-xs text-zinc-500">Existing entities you can link to:</p>
              <div className="flex flex-wrap gap-1.5">
                {linkTargets.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className="rounded-md bg-white/10 px-2 py-1 text-xs text-zinc-300 hover:bg-white/20"
                    onClick={() => setBody((b) => (b ? `${b} [[${e.title}]]` : `[[${e.title}]]`))}
                  >
                    + {e.title || '(untitled)'}
                  </button>
                ))}
              </div>
            </div>
          ) : props.mode === 'create' ? (
            <p className="text-xs text-zinc-500">Create and save this entity first; then edit it to add links, or create another entity and use [[This Entity Title]] there to link back.</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

