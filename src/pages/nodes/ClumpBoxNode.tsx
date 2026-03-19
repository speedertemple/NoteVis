import type { NodeProps } from 'reactflow'
import { useViewport } from 'reactflow'

type Data = {
  title: string
  width: number
  height: number
  contentHeight?: number
  clumpId?: string
  onEditTitle?: (clumpId: string) => void
}

const TITLE_HEIGHT = 56

export function ClumpBoxNode(props: NodeProps<Data>) {
  const data = props.data ?? {}
  const title = typeof data.title === 'string' ? data.title : 'Untitled clump'
  const w = Number.isFinite(data.width) && data.width > 0 ? data.width : 200
  const contentH = Number.isFinite(data.contentHeight) && (data.contentHeight ?? 0) > 0 ? (data.contentHeight ?? 0) : 0
  const totalH = TITLE_HEIGHT + contentH
  const clumpId = data.clumpId
  const onEditTitle = data.onEditTitle
  const canEdit = typeof clumpId === 'string' && typeof onEditTitle === 'function'

  const { zoom } = useViewport()
  // Keep label a constant ~12px on screen by scaling inversely with zoom.
  // Clamp so it doesn't get absurdly large when very zoomed out, or tiny when in.
  const labelScale = Math.min(3, Math.max(0.6, 1 / zoom))
  const labelSize = Math.round(12 * labelScale)
  const labelPadding = `${Math.round(2 * labelScale)}px ${Math.round(8 * labelScale)}px`
  const labelRadius = Math.round(6 * labelScale)
  const labelOffset = Math.round(12 * labelScale)

  return (
    <div
      className="pointer-events-none relative select-none"
      style={{ width: Math.max(120, Math.min(5000, w)), height: totalH }}
    >
      {/* Bounding box */}
      <div
        className="absolute inset-0 rounded-2xl"
        style={{
          border: '1px dashed rgba(255,255,255,0.08)',
          background: 'rgba(255,255,255,0.015)',
        }}
        aria-hidden
      />
      {/* Title label — scales inversely with zoom to stay readable */}
      <div
        className={`absolute flex items-center ${canEdit ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
        style={{ top: labelOffset, left: labelOffset }}
        title={canEdit ? 'Double-click to edit title' : undefined}
        onDoubleClick={canEdit && clumpId ? () => onEditTitle(clumpId) : undefined}
      >
        <span
          className={`font-semibold tracking-wide text-zinc-400 ${canEdit ? 'hover:text-zinc-200 transition-colors duration-150' : ''}`}
          style={{
            fontSize: labelSize,
            padding: labelPadding,
            borderRadius: labelRadius,
            background: 'rgba(255,255,255,0.06)',
            lineHeight: 1.4,
          }}
        >
          {title || 'Untitled clump'}
        </span>
      </div>
    </div>
  )
}
