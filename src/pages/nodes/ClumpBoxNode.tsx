import type { NodeProps } from 'reactflow'

type Data = {
  title: string
  width: number
  height: number
  clumpId?: string
  onEditTitle?: (clumpId: string) => void
}

const TITLE_HEIGHT = 56

export function ClumpBoxNode(props: NodeProps<Data>) {
  const data = props.data ?? {}
  const title = typeof data.title === 'string' ? data.title : 'Untitled clump'
  const w = Number.isFinite(data.width) && data.width > 0 ? data.width : 200
  const clumpId = data.clumpId
  const onEditTitle = data.onEditTitle
  const canEdit = typeof clumpId === 'string' && typeof onEditTitle === 'function'

  return (
    <div
      className="pointer-events-none relative select-none flex items-center justify-center"
      style={{ width: Math.max(120, Math.min(5000, w)), height: TITLE_HEIGHT }}
    >
      <div
        className={`text-center text-3xl font-bold tracking-tight text-white truncate max-w-full px-2 ${canEdit ? 'pointer-events-auto cursor-pointer hover:text-amber-100' : 'pointer-events-none'}`}
        title={canEdit ? 'Double-click to edit title' : undefined}
        onDoubleClick={canEdit && clumpId ? () => onEditTitle(clumpId) : undefined}
      >
        {title || 'Untitled clump'}
      </div>
    </div>
  )
}
