// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useEffect, useRef, useState } from 'react';
import {
  buildBlankIssueUrl,
  buildIssueUrl,
  getIssueUrlLength,
  GITHUB_URL_LIMIT,
  type ExerciseReport,
} from '../../domain/exercise-report';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';

export interface PreviewStepProps {
  report: ExerciseReport;
  repoUrl: string;
  /** Test seam for clipboard copy; defaults to `navigator.clipboard.writeText`. */
  copyText?: (text: string) => Promise<void>;
  /** Test seam for opening a new browser tab; defaults to `window.open(..., '_blank', 'noopener,noreferrer')`. */
  openExternal?: (url: string) => void;
}

async function defaultCopyText(text: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    throw new Error('Clipboard API unavailable');
  }
  await navigator.clipboard.writeText(text);
}

function defaultOpenExternal(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Step 2 of Exercise Report: inspect exact output, verify URL length, and open GitHub Issue or copy text. */
export function PreviewStep({
  report,
  repoUrl,
  copyText = defaultCopyText,
  openExternal = defaultOpenExternal,
}: PreviewStepProps) {
  const { t } = useI18n();
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const fallbackRef = useRef<HTMLTextAreaElement>(null);

  const issueUrl = buildIssueUrl(report, repoUrl);
  const urlLength = getIssueUrlLength(report, repoUrl);
  const tooLong = issueUrl === null;
  const blankIssueUrl = buildBlankIssueUrl(report.title, repoUrl);
  const fullClipboardText = `${report.title}\n\n${report.markdown}`;

  useEffect(() => {
    if (copyStatus === 'fallback' && fallbackRef.current) {
      fallbackRef.current.focus();
      fallbackRef.current.select();
    }
  }, [copyStatus]);

  async function handleCopy(): Promise<boolean> {
    try {
      await copyText(fullClipboardText);
      setCopyStatus('copied');
      return true;
    } catch {
      setCopyStatus('fallback');
      return false;
    }
  }

  async function handleCopyAndOpenBlank() {
    // Start clipboard write and openExternal synchronously inside the user gesture before any await,
    // so iOS Safari never blocks the new tab.
    const copyPromise = handleCopy();
    openExternal(blankIssueUrl);
    await copyPromise;
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-sm leading-relaxed text-[var(--muted)]">
        {t('exerciseReport.preview.notice')}
      </p>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5">
        <div className="text-xs text-[var(--muted)]">{t('exerciseReport.preview.titleLabel')}</div>
        <div className="mt-0.5 text-sm font-semibold break-words text-[var(--text)]">
          {report.title}
        </div>
      </div>

      {copyStatus === 'fallback' ? (
        <div className="flex flex-col gap-2">
          <p
            role="alert"
            className="rounded-xl border border-[var(--warn)] bg-[var(--warn-dim)] px-3 py-2 text-xs font-medium text-[var(--text)]"
          >
            {t('exerciseReport.preview.copyFallbackHint')}
          </p>
          <textarea
            ref={fallbackRef}
            readOnly
            rows={12}
            aria-label={t('exerciseReport.preview.copyFallbackLabel')}
            value={fullClipboardText}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-xl border border-[var(--accent)] bg-[var(--inset)] p-3 font-mono text-xs leading-relaxed text-[var(--text2)]"
          />
        </div>
      ) : (
        <pre className="max-h-80 overflow-auto rounded-xl border border-[var(--line)] bg-[var(--inset)] p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-[var(--text2)]">
          {report.markdown}
        </pre>
      )}

      <div
        role={tooLong ? 'alert' : 'status'}
        className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
          tooLong
            ? 'border-[var(--warn)] bg-[var(--warn-dim)] text-[var(--text)]'
            : 'border-[var(--accent)]/40 bg-[var(--accent-dim)] text-[var(--text)]'
        }`}
      >
        {tooLong
          ? t('exerciseReport.preview.lengthTooLong', { len: urlLength, limit: GITHUB_URL_LIMIT })
          : t('exerciseReport.preview.lengthOk', { len: urlLength, limit: GITHUB_URL_LIMIT })}
      </div>

      {copyStatus === 'copied' && (
        <p
          role="status"
          className="rounded-xl bg-[var(--accent)] px-3 py-2 text-center text-sm font-semibold text-[var(--on)]"
        >
          {t('exerciseReport.preview.copied')}
        </p>
      )}

      <div className="mt-auto flex flex-col gap-2 border-t border-[var(--line)] pt-3">
        {tooLong ? (
          <Button
            variant="primary"
            onClick={() => void handleCopyAndOpenBlank()}
            className="min-h-12 w-full text-base font-bold"
          >
            {t('exerciseReport.preview.copyAndOpenBlank')}
          </Button>
        ) : (
          <a
            href={issueUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={
              openExternal !== defaultOpenExternal
                ? (e) => {
                    e.preventDefault();
                    openExternal(issueUrl);
                  }
                : undefined
            }
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-base font-bold text-[var(--on)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('exerciseReport.preview.openGithub')}
          </a>
        )}

        <Button
          onClick={() => void handleCopy()}
          className="min-h-12 w-full text-base font-semibold"
        >
          {t('exerciseReport.preview.copyText')}
        </Button>

        <p className="text-center text-xs text-[var(--muted)]">
          {t('exerciseReport.preview.noAccountHint')}
        </p>
      </div>
    </div>
  );
}
