import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export function Modal(props: {
  open: boolean
  onClose: () => void
  title?: string
  children: React.ReactNode
}) {
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!props.open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        props.onClose()
        return
      }
      if (e.key !== 'Tab' || !contentRef.current) return
      const focusable = contentRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault()
          last?.focus()
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [props.open, props.onClose])

  useEffect(() => {
    if (!props.open || !contentRef.current) return
    const focusable = contentRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
    const first = focusable[0]
    if (first) {
      first.focus({ preventScroll: true })
    }
  }, [props.open])

  if (!props.open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={props.title ? 'modal-title' : undefined}
    >
      <div
        className="modal-backdrop absolute inset-0 cursor-pointer bg-black/60"
        onClick={props.onClose}
        aria-hidden="true"
      />
      <div
        ref={contentRef}
        className="modal-content relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-zinc-900 p-4 shadow-2xl"
      >
        {props.title ? (
          <div id="modal-title" className="mb-3 text-sm font-semibold text-zinc-100">{props.title}</div>
        ) : null}
        {props.children}
      </div>
    </div>
  )
}
