// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n';
import { usePwa } from '../../pwa/context';
import { formatDisplayVersion } from '../../pwa/version';
import { Button } from '../../ui/Button';

type UpdateUiState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'up-to-date'; version: string }
  | { kind: 'updating'; targetVersion: string | null }
  | { kind: 'restart-required' }
  | { kind: 'error' };

function readOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export interface UpdateCheckRowProps {
  sourceCodeUrl: string;
  /** Optional overrides for deterministic unit tests. */
  appVersion?: string;
  appCommit?: string;
  timeoutMs?: number;
}

/**
 * Version/commit footer inside the Settings "Device status & about" card with
 * a manual "Check for updates" button backed by the shared PR #6 `sw-update` flow.
 */
export function UpdateCheckRow({
  sourceCodeUrl,
  appVersion = __APP_VERSION__,
  appCommit = __APP_COMMIT__,
  timeoutMs,
}: UpdateCheckRowProps) {
  const { t } = useI18n();
  const pwa = usePwa();
  const [online, setOnline] = useState(readOnline);
  const [state, setState] = useState<UpdateUiState>({ kind: 'idle' });

  useEffect(() => {
    const sync = () => setOnline(readOnline());
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  async function handleCheck() {
    if (!readOnline()) {
      setOnline(false);
      return;
    }
    setState({ kind: 'checking' });
    try {
      const outcome = await pwa.checkAndApplyUpdate({
        currentVersion: appVersion,
        timeoutMs,
        onUpdating: (targetVersion) => {
          setState({ kind: 'updating', targetVersion });
        },
      });
      if (outcome.status === 'up-to-date') {
        setState({ kind: 'up-to-date', version: outcome.version });
      } else if (outcome.status === 'updating') {
        setState({ kind: 'updating', targetVersion: outcome.targetVersion });
      } else if (outcome.status === 'restart-required') {
        setState({ kind: 'restart-required' });
      } else {
        setState({ kind: 'error' });
      }
    } catch {
      setState({ kind: 'error' });
    }
  }

  const busy = state.kind === 'checking' || state.kind === 'updating';

  let statusText = '';
  if (state.kind === 'checking') {
    statusText = t('settings.update.checking');
  } else if (state.kind === 'up-to-date') {
    statusText = t('settings.update.upToDate', { version: state.version });
  } else if (state.kind === 'updating') {
    statusText = state.targetVersion
      ? t('settings.update.updatingVersion', { version: state.targetVersion })
      : t('settings.update.updatingGeneric');
  } else if (state.kind === 'restart-required') {
    statusText = t('settings.update.restartRequired');
  } else if (state.kind === 'error') {
    statusText = t('settings.update.failed');
  }

  return (
    <div className="flex flex-col gap-2 border-t border-slate-700 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--text)]">
          {t('app.name')} {formatDisplayVersion(appVersion, appCommit)}
        </span>
        <Button disabled={!online || busy} onClick={() => void handleCheck()}>
          {state.kind === 'checking' ? t('settings.update.checking') : t('settings.update.check')}
        </Button>
      </div>

      {!online && (
        <p role="status" className="text-xs text-[var(--muted)]">
          {t('settings.update.offline')}
        </p>
      )}

      {online && statusText && (
        <p
          role={state.kind === 'error' ? 'alert' : 'status'}
          className={
            state.kind === 'error'
              ? 'text-sm text-[var(--danger-text)]'
              : state.kind === 'restart-required'
                ? 'rounded-lg border border-[var(--warn)] bg-[var(--inset)] px-3 py-2 text-sm text-[var(--text)]'
                : 'text-sm text-[var(--text2)]'
          }
        >
          {statusText}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>AGPL-3.0-or-later</span>
        <a
          href={sourceCodeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-slate-100"
        >
          {t('footer.sourceCode')}
        </a>
      </div>
    </div>
  );
}
