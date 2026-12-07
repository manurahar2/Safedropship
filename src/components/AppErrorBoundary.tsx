import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react'

/**
 * Last line of defence against a blank screen.
 *
 * A single bad value used to throw inside one widget's render and React unmounted
 * the entire tree, leaving the seller with a white page and no way back. This
 * boundary keeps the shell alive and says what happened, with a way to retry.
 *
 * `compact` is for one section inside the dashboard: the sidebar, header and the
 * rest of the workspace stay usable while that section asks to be retried.
 */
type Props = { children: ReactNode; compact?: boolean; label?: string }
type State = { message: string; attempt: number }

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { message: '', attempt: 0 }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    /* Kept in the console so a report can name the component that threw. */
    console.error('[SafeDropship] render failed', error, info.componentStack)
  }

  retry = () => this.setState(current => ({ message: '', attempt: current.attempt + 1 }))

  render() {
    const { message } = this.state
    if (!message) {
      /* Every retry remounts the subtree, so a fresh read can succeed. */
      return <div key={this.state.attempt}>{this.props.children}</div>
    }

    if (this.props.compact) {
      return (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-bold text-amber-900">
                {this.props.label ? `${this.props.label} could not be shown` : 'This section could not be shown'}
              </div>
              <p className="mt-0.5 break-words text-[11px] leading-snug text-amber-800">
                The rest of your workspace still works. {message}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button onClick={this.retry} className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-900 shadow-sm hover:bg-amber-100">
                  <RotateCcw className="h-3 w-3" /> Try again
                </button>
                <button onClick={() => window.location.reload()} className="flex items-center gap-1 rounded-lg border border-amber-300 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100">
                  <RefreshCw className="h-3 w-3" /> Reload
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F6F8] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[13px] font-black text-white" style={{ background: 'var(--sd-s, #B91C1C)' }}>S</span>
            <span className="text-[15px] font-extrabold">SafeDropship</span>
          </div>
          <h1 className="mt-3 text-base font-extrabold text-slate-900">Something broke while drawing this page</h1>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-600">
            Your account, imports and stores are untouched — only this screen failed to render.
          </p>
          <p className="mt-2 break-words rounded-lg bg-slate-50 px-2.5 py-2 text-[10.5px] text-slate-500">{message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={this.retry} className="flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-bold text-white" style={{ background: 'var(--sd-s, #B91C1C)' }}>
              <RotateCcw className="h-3.5 w-3.5" /> Try again
            </button>
            <button onClick={() => window.location.reload()} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-[12px] font-bold text-slate-700 hover:bg-slate-50">
              <RefreshCw className="h-3.5 w-3.5" /> Reload
            </button>
            <a href="/dashboard" className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-[12px] font-bold text-slate-700 hover:bg-slate-50">
              Open dashboard
            </a>
          </div>
        </div>
      </div>
    )
  }
}
