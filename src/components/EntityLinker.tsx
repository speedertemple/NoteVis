import { useMemo, useState } from 'react'
import type { EntityId, EntityRecord } from '../lib/types'
import { Button } from './ui/Button'
import { Select } from './ui/Select'

export function EntityLinker(props: {
  currentId: EntityId
  entities: EntityRecord[]
  onCreateLink: (toId: EntityId) => Promise<void> | void
}) {
  const [toId, setToId] = useState<string>('')

  const options = useMemo(
    () => props.entities.filter((e) => e.id !== props.currentId).sort((a, b) => a.title.localeCompare(b.title)),
    [props.entities, props.currentId],
  )

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-zinc-800/80 p-3">
      <div className="text-xs font-semibold text-zinc-400">Add a link</div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex-1">
          <Select value={toId} onChange={(e) => setToId(e.target.value)}>
            <option value="">Choose an entity…</option>
            {options.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title || '(untitled)'} ({e.type})
              </option>
            ))}
          </Select>
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={!toId}
          onClick={async () => {
            if (!toId) return
            await props.onCreateLink(toId)
            setToId('')
          }}
        >
          Link
        </Button>
      </div>
      <div className="text-xs text-zinc-500">Creates a directional link; backlinks show the reverse automatically.</div>
    </div>
  )
}

