import type { NodeProps } from 'reactflow'
import { Handle, Position } from 'reactflow'
import { EntityBadge } from '../../components/EntityBadge'
import { RenderedBody } from '../../components/RenderedBody'
import type { EntityId, EntityRecord } from '../../lib/types'

type Data = {
  entity: EntityRecord
  allEntities: EntityRecord[]
  size?: 'main' | 'small'
  onLinkClick?: () => void
  onOpenEntity?: (id: EntityId) => void
}

const TYPE_ACCENT: Record<string, string> = {
  note: '#fbbf24',
  person: '#60a5fa',
  event: '#34d399',
}

export function EntityCardNode(props: NodeProps<Data>) {
  const e = props.data.entity
  const allEntities = props.data.allEntities ?? []
  const size = props.data.size ?? 'main'
  const onLinkClick = props.data.onLinkClick
  const isSmall = size === 'small'
  const isDragging = props.dragging ?? false
  const accent = TYPE_ACCENT[e.type] ?? '#fbbf24'

  return (
    <div
      className={`group relative select-none cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/95 shadow-lg shadow-black/40 transition-[transform,box-shadow,border-color] duration-200 ease-out hover:border-white/20 hover:shadow-xl hover:shadow-black/50 hover:scale-[1.01] active:scale-[0.99] ${
        isDragging ? 'scale-[1.02] shadow-xl shadow-black/60 border-white/25' : ''
      } ${isSmall ? 'w-[200px] p-2' : 'w-[260px] p-3'}`}
      title="Click to open"
      style={{ backdropFilter: 'blur(12px)' }}
    >
      {/* Colored left accent stripe */}
      <div className="absolute left-0 top-0 bottom-0 w-0.5 rounded-l-2xl" style={{ background: accent, opacity: 0.7 }} aria-hidden />
      {/* Four sides: edges connect to the closest side (handles at center of each edge) */}
      <Handle type="source" id="src-top" position={Position.Top} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="target" id="tgt-top" position={Position.Top} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="source" id="src-right" position={Position.Right} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="target" id="tgt-right" position={Position.Right} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="source" id="src-bottom" position={Position.Bottom} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="target" id="tgt-bottom" position={Position.Bottom} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="source" id="src-left" position={Position.Left} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <Handle type="target" id="tgt-left" position={Position.Left} className="w-2! h-2! border-0! bg-transparent! opacity-0" />
      <div className={`flex items-start justify-between gap-2 ${isSmall ? 'mb-1' : 'mb-2'}`}>
        <EntityBadge type={e.type} />
        {onLinkClick ? (
          <button
            type="button"
            className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 transition-transform duration-150 hover:bg-amber-500/30 active:scale-95"
            onClick={(ev) => {
              ev.stopPropagation()
              onLinkClick()
            }}
            title="Link this to another note or person"
          >
            Link
          </button>
        ) : null}
      </div>
      <div className={`line-clamp-2 font-semibold text-zinc-100 ${isSmall ? 'mb-0.5 text-xs' : 'mb-1 text-sm'}`}>{e.title || '(untitled)'}</div>
      {e.type === 'event' && e.eventDate ? <div className="text-xs font-medium text-zinc-500">{e.eventDate}</div> : null}
      <div
        className={`mt-2 overflow-hidden text-zinc-400 ${isSmall ? 'line-clamp-2 text-[11px]' : 'line-clamp-3 text-xs'}`}
        onClick={(ev) => {
          if ((ev.target as HTMLElement).closest('a')) ev.stopPropagation()
        }}
      >
        {e.body ? (
          <RenderedBody
            body={e.body}
            allEntities={allEntities}
            currentEntityId={e.id}
            className={isSmall ? 'text-[11px]' : 'text-xs'}
          />
        ) : (
          <span className="text-zinc-500">—</span>
        )}
      </div>
      {(e.tags ?? []).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {(e.tags ?? []).slice(0, isSmall ? 2 : 3).map((tag) => (
            <span key={tag} className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-zinc-500 leading-none">
              {tag}
            </span>
          ))}
          {(e.tags ?? []).length > (isSmall ? 2 : 3) && (
            <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-zinc-500 leading-none">
              +{(e.tags ?? []).length - (isSmall ? 2 : 3)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
