import type { EntityType } from '../lib/types'

export function EntityBadge(props: { type: EntityType }) {
  const label = props.type === 'note' ? 'Note' : props.type === 'person' ? 'Person' : 'Event'
  const cls =
    props.type === 'note'
      ? 'bg-amber-500/20 text-amber-300'
      : props.type === 'person'
        ? 'bg-blue-500/20 text-blue-300'
        : 'bg-emerald-500/20 text-emerald-300'

  return <span className={['inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold', cls].join(' ')}>{label}</span>
}

