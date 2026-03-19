import { forwardRef, type InputHTMLAttributes } from 'react'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(props, ref) {
  const { className, ...rest } = props
  return (
    <input
      ref={ref}
      className={[
        'w-full rounded-xl border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 outline-none',
        'focus:border-amber-500/50 focus:ring-2 focus:ring-amber-500/20',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    />
  )
})

