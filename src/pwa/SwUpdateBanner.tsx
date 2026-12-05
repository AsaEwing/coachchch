// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLocation } from 'wouter';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { usePwa } from './context';
import { isSessionPath } from './reload-guard';

/**
 * Top banner shown when a new Service Worker is waiting.
 * Never forces a reload during an active workout (/sessions/:id).
 */
export function SwUpdateBanner() {
  const { t } = useI18n();
  const { swUpdateAvailable, swUpdating, applySwUpdate } = usePwa();
  const [location] = useLocation();

  if (!swUpdateAvailable) return null;

  const inSession = isSessionPath(location);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--text)]"
    >
      <p className="min-w-0 flex-1">
        {inSession ? t('upgrade.swAvailableInSession') : t('upgrade.swAvailable')}
      </p>
      {!inSession && (
        <Button
          variant="primary"
          disabled={swUpdating}
          onClick={() => void applySwUpdate()}
          className="shrink-0"
        >
          {swUpdating ? t('upgrade.swUpdating') : t('upgrade.swApplyNow')}
        </Button>
      )}
    </div>
  );
}
