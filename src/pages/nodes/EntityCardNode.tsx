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

export function EntityCardNode(props: NodeProps<Data>) {
  const e = props.data.entity
  const allEntities = props.data.allEntities ?? []
  const size = props.data.size ?? 'main'
  const onLinkClick = props.data.onLinkClick
  const isSmall = size === 'small'
  const isDragging = props.dragging ?? false

  return (
    <div
      className={`group relative select-none cursor-pointer rounded-2xl border border-white/15 bg-zinc-800/95 shadow-lg shadow-black/20 transition-[transform,box-shadow] duration-200 ease-out hover:shadow-xl hover:shadow-black/25 hover:scale-[1.01] active:scale-[0.99] ${
        isDragging ? 'scale-[1.02] shadow-xl shadow-black/30 ring-2 ring-amber-400/30' : ''
      } ${isSmall ? 'w-[200px] p-2' : 'w-[260px] p-3'}`}
      title="Click to open"
    >
      {/* Four sides: edges connect to the closest side (handles at center of each edge) */}
      <Handle type="source" id="src-top" position={Position.Top} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="target" id="tgt-top" position={Position.Top} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="source" id="src-right" position={Position.Right} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="target" id="tgt-right" position={Position.Right} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="source" id="src-bottom" position={Position.Bottom} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="target" id="tgt-bottom" position={Position.Bottom} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="source" id="src-left" position={Position.Left} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <Handle type="target" id="tgt-left" position={Position.Left} className="w-2.5! h-2.5! border-2! border-zinc-500! bg-zinc-600! opacity-0 hover:opacity-100 group-hover:opacity-100" />
      <div className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full border border-amber-400/50 bg-amber-500 shadow-md" aria-hidden />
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
    </div>
  )
}
