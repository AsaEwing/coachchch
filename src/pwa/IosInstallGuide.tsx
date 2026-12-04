// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { usePwa } from './context';

function ShareIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-6 shrink-0 text-sky-400"
    >
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}

function AddHomeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-6 shrink-0 text-sky-400"
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </svg>
  );
}

function IosInstallSteps() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-slate-300">{t('iosGuide.reason')}</p>
      <ol className="flex flex-col gap-2">
        <li className="flex items-center gap-3 rounded-lg bg-slate-800 p-3">
          <ShareIcon />
          <span>{t('iosGuide.step1')}</span>
        </li>
        <li className="flex items-center gap-3 rounded-lg bg-slate-800 p-3">
          <AddHomeIcon />
          <span>{t('iosGuide.step2')}</span>
        </li>
        <li className="flex items-center gap-3 rounded-lg bg-slate-800 p-3">
          <span
            aria-hidden="true"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-sky-400 text-xs font-bold text-sky-400"
          >
            3
          </span>
          <span>{t('iosGuide.step3')}</span>
        </li>
      </ol>
    </div>
  );
}

/** Shown once on first launch in iOS Safari tabs (§6.3); remembered after dismissal. */
export function IosInstallBanner() {
  const { t } = useI18n();
  const { showIosBanner, dismissIosBanner } = usePwa();
  if (!showIosBanner) return null;
  return (
    <section
      aria-label={t('iosGuide.title')}
      className="border-b border-slate-700 bg-slate-900 px-4 py-3"
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-3 rounded-xl border border-sky-400/50 bg-slate-800/60 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold">{t('iosGuide.title')}</h2>
          <Button variant="ghost" aria-label={t('common.close')} onClick={dismissIosBanner}>
            ✕
          </Button>
        </div>
        <IosInstallSteps />
        <div className="flex justify-end">
          <Button variant="primary" onClick={dismissIosBanner}>
            {t('iosGuide.dismiss')}
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Re-openable iOS Add to Home Screen guide dialog triggered from Settings (§6.3). */
export function IosInstallDialog() {
  const { t } = useI18n();
  const { iosGuideOpen, setIosGuideOpen } = usePwa();
  return (
    <Dialog open={iosGuideOpen} onOpenChange={setIosGuideOpen} title={t('iosGuide.title')}>
      <IosInstallSteps />
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => setIosGuideOpen(false)}>
          {t('common.close')}
        </Button>
      </div>
    </Dialog>
  );
}
