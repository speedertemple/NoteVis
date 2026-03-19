import type { ButtonHTMLAttributes } from 'react'

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const { variant = 'secondary', className, ...rest } = props
  const base =
    'inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold transition-[transform,colors] duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:ring-offset-2 focus:ring-offset-zinc-900 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]'
  const styles =
    variant === 'primary'
      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
      : variant === 'danger'
        ? 'bg-red-600 text-white hover:bg-red-500'
        : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700 border border-white/10'

  return <button className={[base, styles, className].filter(Boolean).join(' ')} {...rest} />
}

