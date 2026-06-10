import { Component, type ErrorInfo, type ReactNode } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Brand } from "./Brand";

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Exilium renderer failure", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="fatal-error">
        <Brand />
        <span className="fatal-error__icon"><CircleAlert size={28} /></span>
        <h1>The browser interface stopped unexpectedly.</h1>
        <p>{this.state.error.message || "An unknown renderer error occurred."}</p>
        <button onClick={() => window.location.reload()}>
          <RefreshCw size={15} /> Reload interface
        </button>
      </main>
    );
  }
}
