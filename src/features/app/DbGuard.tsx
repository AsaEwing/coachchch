// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { CURRENT_SCHEMA_VERSION } from '../../domain/schema/project';
import { useI18n } from '../../i18n';
import { usePwa } from '../../pwa/context';
import { canAutoReloadNow } from '../../pwa/reload-guard';
import {
  attachDbLifecycle,
  checkAndStampSchemaVersion,
  SCHEMA_VERSION_KEY,
  subscribeWipeBroadcast,
  type DbGuardStatus,
} from '../../storage';
import { Button } from '../../ui/Button';
import { useRepo } from './repo';

const defaultReload = () => window.location.reload();
const defaultReplaceHome = () => window.location.replace('/');

/**
 * Guards the app against incompatible database versions, cross-tab Dexie upgrades,
 * blocked IndexedDB opens, and cross-tab full data wipes (§upgrade-protection).
 */
export function DbGuard({
  children,
  reload = defaultReload,
  replaceHome = defaultReplaceHome,
}: {
  children: ReactNode;
  reload?: () => void;
  replaceHome?: () => void;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const pwa = usePwa();
  const locationRef = useRef(typeof window !== 'undefined' ? window.location.pathname : '/');
  const reloadRef = useRef(reload);
  const replaceHomeRef = useRef(replaceHome);
  useEffect(() => {
    reloadRef.current = reload;
    replaceHomeRef.current = replaceHome;
  }, [reload, replaceHome]);
  const [status, setStatus] = useState<DbGuardStatus | null>(null);
  const [stalled, setStalled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== null) return;
    const timer = window.setTimeout(() => setStalled(true), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    let active = true;
    let purged = false;
    const runCheck = () => {
      void checkAndStampSchemaVersion(repo.db, CURRENT_SCHEMA_VERSION).then(
        (result) => {
          if (active) {
            setStatus((prev) => (prev?.kind === 'versionchange' ? prev : result));
            if (result.kind === 'ok' && !purged) {
              purged = true;
              // Startup housekeeping (§6.5); runs only after schema guard approves this DB.
              void repo.purgeExpiredTombstones().catch(() => undefined);
            }
          }
        },
        () => {
          if (active) {
            setStatus((prev) => prev ?? { kind: 'ok' });
          }
        },
      );
    };

    const detach = attachDbLifecycle(repo.db, {
      onBlocked: () => {
        if (active) setStatus({ kind: 'blocked' });
      },
      onUnblocked: () => {
        if (!active) return;
        setStatus((prev) => {
          if (prev?.kind === 'blocked') {
            runCheck();
          }
          return prev;
        });
      },
      onVersionChange: (ev) => {
        if (!active) return;
        // Another tab is upgrading the DB: auto-reload only on safe read-only views.
        if (ev.newVersion && ev.newVersion > 0 && canAutoReloadNow(locationRef.current)) {
          reloadRef.current();
          return;
        }
        setStatus({ kind: 'versionchange' });
      },
    });

    const detachWipe = subscribeWipeBroadcast({
      onWipeStart: () => {
        repo.db.close({ disableAutoOpen: true });
      },
      onWipeComplete: () => {
        if (active) replaceHomeRef.current();
      },
    });

    runCheck();

    return () => {
      active = false;
      detach();
      detachWipe();
    };
  }, [repo]);

  async function handleUpdateAndReload() {
    setBusy(true);
    try {
      await pwa.checkForSwUpdate();
      if (pwa.swUpdateAvailable) {
        await pwa.applySwUpdate();
        return;
      }
    } finally {
      reloadRef.current();
    }
  }

  if (status === null) {
    return (
      <main
        role={stalled ? 'alert' : 'status'}
        className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-4 bg-[var(--bg)] px-4 py-8 text-[var(--text)]"
      >
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <p className="text-base font-medium">{t('upgrade.dbLoading')}</p>
          {stalled && (
            <>
              <p className="text-sm leading-relaxed text-[var(--text2)]">
                {t('upgrade.dbSlowHint')}
              </p>
              <div className="flex justify-end">
                <Button variant="primary" onClick={reload}>
                  {t('upgrade.reload')}
                </Button>
              </div>
            </>
          )}
        </section>
      </main>
    );
  }

  if (status.kind === 'blocked') {
    return (
      <main
        role="alert"
        className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-4 bg-[var(--bg)] px-4 py-8 text-[var(--text)]"
      >
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--warn)] bg-[var(--surface)] p-6">
          <h1 className="text-xl font-bold">{t('upgrade.dbBlockedTitle')}</h1>
          <p className="text-sm leading-relaxed text-[var(--text2)]">
            {t('upgrade.dbBlockedBody')}
          </p>
          <div className="flex justify-end">
            <Button variant="primary" onClick={reload}>
              {t('upgrade.reload')}
            </Button>
          </div>
        </section>
      </main>
    );
  }

  if (status.kind === 'too_new') {
    return (
      <main
        role="alert"
        className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-4 bg-[var(--bg)] px-4 py-8 text-[var(--text)]"
      >
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--accent)] bg-[var(--surface)] p-6">
          <h1 className="text-xl font-bold">{t('upgrade.dataTooNewTitle')}</h1>
          <p className="text-sm leading-relaxed text-[var(--text2)]">
            {t('upgrade.dataTooNewBody')}
          </p>
          <div className="flex justify-end">
            <Button variant="primary" disabled={busy} onClick={() => void handleUpdateAndReload()}>
              {busy ? t('upgrade.swUpdating') : t('upgrade.updateAndReload')}
            </Button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <>
      <LocationTracker locationRef={locationRef} />
      {status.kind === 'ok' && (
        <SchemaVersionWatcher
          onTooNew={(storedVersion) => setStatus({ kind: 'too_new', storedVersion })}
        />
      )}
      {status.kind === 'versionchange' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--warn)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--text)]"
        >
          <p className="min-w-0 flex-1">{t('upgrade.versionChangeBanner')}</p>
          <Button variant="primary" onClick={reload} className="shrink-0">
            {t('upgrade.reload')}
          </Button>
        </div>
      )}
      {children}
    </>
  );
}

/** Keeps locationRef synced with wouter synchronously at commit without re-rendering DbGuard. */
function LocationTracker({ locationRef }: { locationRef: { current: string } }) {
  const [location] = useLocation();
  useLayoutEffect(() => {
    locationRef.current = location;
  }, [location, locationRef]);
  return null;
}

/** Watches kv.schemaVersion while the DB is open so cross-tab logical bumps trigger the guard live. */
function SchemaVersionWatcher({ onTooNew }: { onTooNew: (version: number) => void }) {
  const repo = useRepo();
  const stored = useLiveQuery(async () => {
    const row = await repo.db.kv.get(SCHEMA_VERSION_KEY);
    return typeof row?.value === 'number' ? row.value : null;
  }, [repo]);

  useEffect(() => {
    if (stored !== null && stored !== undefined && stored > CURRENT_SCHEMA_VERSION) {
      onTooNew(stored);
    }
  }, [stored, onTooNew]);

  return null;
}
