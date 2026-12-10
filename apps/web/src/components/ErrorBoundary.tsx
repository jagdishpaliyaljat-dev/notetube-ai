import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the console useful for local development; no data leaves the device.
    console.error('NoteTube AI crashed:', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid min-h-dvh place-items-center bg-bg px-6 text-ink">
        <div className="w-full max-w-[380px] rounded-3xl border border-line bg-surface p-6 text-center shadow-xl">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-bad-soft text-bad">
            <span className="text-xl font-black">!</span>
          </div>
          <h1 className="mt-3 text-[17px] font-extrabold">Something broke on this screen</h1>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            Your notes are safe. Reload the app to continue — if it happens again, clear this site&apos;s data.
          </p>
          <button className="btn btn-primary mt-4 w-full" onClick={() => window.location.reload()}>
            Reload app
          </button>
          <button className="btn btn-ghost mt-1 w-full text-[13px]" onClick={() => window.location.assign('/')}>
            Go home
          </button>
        </div>
      </div>
    )
  }
}
