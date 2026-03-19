import { Component, type ErrorInfo, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

type Props = { children: ReactNode }
type State = { error: Error | null; componentStack: string | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: null }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary] Caught error:', error)
    console.error('[ErrorBoundary] Error message:', error?.message)
    console.error('[ErrorBoundary] Error stack:', error?.stack)
    console.error('[ErrorBoundary] Component stack:', info.componentStack)
    this.setState({ componentStack: info.componentStack ?? null })
  }

  handleClearClumpsAndReload = async () => {
    try {
      await supabase.from('clumps').delete().neq('id', '')
    } catch {
      // ignore
    }
    this.setState({ error: null })
    window.location.reload()
  }

  handleReload = () => {
    this.setState({ error: null })
    window.location.reload()
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0a0b] p-6 text-zinc-200 max-w-2xl mx-auto">
          <h1 className="text-lg font-semibold text-zinc-100">Something went wrong</h1>
          <p className="max-w-md text-center text-sm text-zinc-400">
            The app crashed. This can happen after creating a clump. Clear clumps and reload to recover.
          </p>
          <details className="w-full max-w-lg text-left">
            <summary className="cursor-pointer text-sm font-medium text-amber-400 hover:text-amber-300">Debug: show error details</summary>
            <pre className="mt-2 overflow-auto rounded-lg bg-zinc-900 p-3 text-xs text-red-300 whitespace-pre-wrap max-h-64">
              {this.state.error?.message ?? 'Unknown error'}
              {'\n\n--- Stack ---\n'}
              {this.state.error?.stack ?? '(no stack)'}
              {this.state.componentStack ? `\n\n--- Component stack ---\n${this.state.componentStack}` : ''}
            </pre>
          </details>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={this.handleClearClumpsAndReload}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Clear clumps and reload
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-xl border border-white/20 bg-zinc-800 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-700"
            >
              Just reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
