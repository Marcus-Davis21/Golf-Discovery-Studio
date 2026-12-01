import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import { FirestoreErrorInfo } from '../firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  firestoreInfo: FirestoreErrorInfo | null;
}

export class FirestoreErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    firestoreInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    let firestoreInfo: FirestoreErrorInfo | null = null;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed === 'object' && 'operationType' in parsed && 'error' in parsed) {
        firestoreInfo = parsed as FirestoreErrorInfo;
      }
    } catch {
      // Standard React runtime error
    }

    return {
      hasError: true,
      errorMessage: firestoreInfo ? firestoreInfo.error : error.message || 'An unexpected error occurred.',
      firestoreInfo,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', firestoreInfo: null });
  };

  public render() {
    if (this.state.hasError) {
      const { firestoreInfo, errorMessage } = this.state;
      const isPermissionIssue =
        errorMessage.toLowerCase().includes('permission') ||
        errorMessage.toLowerCase().includes('insufficient');

      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                {isPermissionIssue ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {isPermissionIssue ? 'Cloud Workspace Permission Notice' : 'Application Recovery'}
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {isPermissionIssue
                    ? 'Your Google account does not currently have Firestore access to this study record, or the Lead Admin needs to sync team access.'
                    : 'Golf Discovery Studio encountered a recoverable error while syncing data.'}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-700 break-words space-y-1">
              <div>
                <span className="font-bold text-slate-900">Detail:</span> {errorMessage}
              </div>
              {firestoreInfo?.path && (
                <div>
                  <span className="font-bold text-slate-900">Path:</span> {firestoreInfo.path} ({firestoreInfo.operationType})
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Continue Workspace</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
