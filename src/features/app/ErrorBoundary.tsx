// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { I18nContext } from '../../i18n/context';
import { clearChunkReloadGuard, isChunkLoadError } from '../../pwa/chunk-recovery';
import { Button } from '../../ui/Button';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReload?: () => void;
  onGoHome?: () => void;
}

interface ErrorBoundaryState {
  error: unknown;
}

const defaultReload = () => {
  clearChunkReloadGuard();
  window.location.reload();
};

const defaultGoHome = () => {
  clearChunkReloadGuard();
  window.location.replace('/');
};

/**
 * Global React Error Boundary ensuring render errors or unrecoverable lazy chunk failures
 * never collapse the app into an empty background screen.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  static override contextType = I18nContext;
  declare context: React.ContextType<typeof I18nContext>;

  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(_error: unknown, _info: ErrorInfo): void {
    // Error is rendered in the fallback UI; no telemetry/reporting is sent (zero-backend rule).
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const chunkError = isChunkLoadError(error);
    const t = this.context?.t;
    const title = t
      ? t(chunkError ? 'errorBoundary.chunkTitle' : 'errorBoundary.title')
      : chunkError
        ? 'App 已更新，需要重新整理'
        : '畫面載入發生問題';
    const body = t
      ? t(chunkError ? 'errorBoundary.chunkBody' : 'errorBoundary.body')
      : '別擔心，你的訓練紀錄安全地保存在這台裝置上。請點下方重新整理以恢復畫面。';
    const reloadLabel = t ? t('upgrade.reload') : '重新整理';
    const goHomeLabel = t ? t('errorBoundary.goHome') : '回到首頁';

    const handleReload = this.props.onReload ?? defaultReload;
    const handleGoHome = this.props.onGoHome ?? defaultGoHome;

    return (
      <main
        role="alert"
        className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-4 bg-[var(--bg)] px-4 py-8 text-[var(--text)]"
      >
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--warn)] bg-[var(--surface)] p-6">
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="text-sm leading-relaxed text-[var(--text2)]">{body}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={handleGoHome}>{goHomeLabel}</Button>
            <Button variant="primary" onClick={handleReload}>
              {reloadLabel}
            </Button>
          </div>
        </section>
      </main>
    );
  }
}
