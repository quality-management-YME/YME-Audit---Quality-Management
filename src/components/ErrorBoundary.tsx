import React, { ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: any;
  errorInfo: any;
}

export class ErrorBoundary extends (React.Component as any) {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error: any): State {
    return { hasError: true, error, errorInfo: null };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('Uncaught React Error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-900 text-white p-8 flex items-center justify-center font-sans">
          <div className="max-w-2xl w-full bg-slate-800 border-2 border-rose-500/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-8 h-8 shrink-0" />
              <div>
                <h2 className="text-lg font-black uppercase tracking-wider">
                  {this.props.fallbackTitle || 'Ocorreu um erro na interface'}
                </h2>
                <p className="text-xs text-slate-300">
                  A aplicação capturou uma exceção de renderização.
                </p>
              </div>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl font-mono text-xs text-rose-300 border border-slate-700 overflow-x-auto">
              <strong className="block text-white mb-1">Erro:</strong>
              {this.state.error?.toString()}
            </div>

            {this.state.errorInfo?.componentStack && (
              <details className="text-xs text-slate-400">
                <summary className="cursor-pointer font-bold hover:text-white">Ver Component Stack Trace</summary>
                <pre className="mt-2 p-3 bg-slate-950 rounded border border-slate-700 overflow-x-auto text-[11px] font-mono leading-relaxed">
                  {this.state.errorInfo.componentStack}
                </pre>
              </details>
            )}

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-[#ff6ef6] hover:bg-pink-400 text-[#0b1220] font-black uppercase text-xs tracking-widest rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all"
            >
              <RefreshCw className="w-4 h-4 text-[#0b1220]" />
              <span>Recarregar Página</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
