import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  private getDisplayMessage(err: Error): string {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('insufficient permissions')) {
          return `Access restricted for ${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'database'}. Verify your signed-in role and matching campus details.`;
        }
        return parsed.error;
      }
    } catch {
      // Plain error message
    }
    return err.message || 'An unexpected error occurred.';
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-sb-ambient flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Unable to complete request</h1>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                {this.getDisplayMessage(this.state.error)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
