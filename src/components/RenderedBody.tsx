import { Link } from 'react-router-dom'
import type { EntityRecord } from '../lib/types'
import { getBodySegments } from '../lib/actions'

export function RenderedBody(props: {
  body: string
  allEntities: EntityRecord[]
  currentEntityId?: string
  className?: string
}) {
  const segments = getBodySegments(props.body, props.allEntities, props.currentEntityId)

  return (
    <div className={`whitespace-pre-wrap text-zinc-300 ${props.className ?? ''}`}>
      {segments.map((seg, i) =>
        seg.type === 'text' ? (
          <span key={i}>{seg.content}</span>
        ) : seg.type === 'unresolved' ? (
          <span key={i} className="italic text-zinc-500" title="Unlinked — no matching entity yet">
            {seg.content}
          </span>
        ) : (
          <Link
            key={i}
            to={`/entity/${seg.entity.id}`}
            className="font-medium text-amber-400 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-300 hover:decoration-amber-300"
          >
            {seg.content}
          </Link>
        ),
      )}
    </div>
  )
}
