import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        display = `Database permission or connectivity notice (${parsed.operationType || 'read'} on ${parsed.path || 'record'}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Uncaught ErrorBoundary exception:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--el-canvas)] text-[var(--el-text)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400 mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold text-[var(--el-text)]">Something went wrong</h2>
            </div>
            <p className="text-sm text-[var(--el-text-sec)] leading-relaxed mb-5 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white text-sm font-semibold hover:brightness-110 transition-all cursor-pointer shadow-lg shadow-[#685AE8]/20"
            >
              <RotateCcw className="w-4 h-4" />
              Reload ExamLens
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
