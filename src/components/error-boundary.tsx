import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './ui/button';

type Props = { children: ReactNode };
type State = { error: Error | null };

/** Keeps a render error in one page from blanking the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page error', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="grid min-h-screen place-items-center bg-background px-6 text-center">
          <div role="alert" className="max-w-md">
            <h1 className="font-heading text-2xl font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This page could not be shown. Reload to try again; your saved data is not
              affected.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-md bg-muted p-3 text-left text-xs text-muted-foreground">
              {this.state.error.message}
            </pre>
            <Button className="mt-4" onClick={() => window.location.reload()}>
              Reload
            </Button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
