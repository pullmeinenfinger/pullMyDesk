import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { UiPreferencesContext, useUiPreferences } from '../i18n/I18nContext';

const UNEXPECTED_ERR_SENTINEL = '__ERR_UNEXPECTED__';

interface WorkspaceErrorBoundaryProps {
  areaName: string;
  onResetHome?: () => void;
  children: React.ReactNode;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  static contextType = UiPreferencesContext;
  declare context: React.ContextType<typeof UiPreferencesContext>;

  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error
          ? error.message
          : error
            ? String(error)
            : UNEXPECTED_ERR_SENTINEL,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error(`[pullMyDesk — ${this.props.areaName}]`, error, info.componentStack);
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      const { t, fmt } = this.context;
      const displayError =
        this.state.errorMessage === UNEXPECTED_ERR_SENTINEL
          ? t.errUnexpected
          : this.state.errorMessage;
      return (
        <div className="workspace-error-boundary">
          <div className="workspace-error-card">
            <div className="workspace-error-icon">
              <AlertTriangle size={24} />
            </div>
            <h3>{fmt(t.errBoundaryHeading, { area: this.props.areaName })}</h3>
            <p>{t.errBoundaryBody}</p>
            {displayError && (
              <details className="workspace-error-details">
                <summary>{t.errTechnicalDetails}</summary>
                <code>{displayError}</code>
              </details>
            )}
            <div className="workspace-error-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={this.handleRecover}
              >
                <RotateCcw size={14} /> {t.errRecoverRetry}
              </button>
              {this.props.onResetHome && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    this.handleRecover();
                    this.props.onResetHome?.();
                  }}
                >
                  <Home size={14} /> {t.errReturnOverview}
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export const StudioSuspenseFallback: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useUiPreferences();
  return (
    <div className="studio-suspense-fallback">
      <div className="studio-suspense-spinner" />
      <span>{label ?? t.errLoadingStudio}</span>
    </div>
  );
};
