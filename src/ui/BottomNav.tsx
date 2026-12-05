// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import type { AppMode } from '../domain/schema/settings';
import { useI18n } from '../i18n';

interface NavTab {
  href: string;
  label: string;
  active: boolean;
  icon: ReactNode;
}

function TodayIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" className="fill-current stroke-none" />
    </svg>
  );
}

function ProgramsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current"
      strokeWidth="2"
    >
      <path d="M5 7h14M5 12h14M5 17h10" strokeLinecap="round" />
    </svg>
  );
}

function AnalysisIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v8h8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TraineesIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current"
      strokeWidth="2"
    >
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" strokeLinecap="round" />
      <circle cx="16.5" cy="9" r="2.5" />
      <path d="M15.5 14.5a4.5 4.5 0 0 1 5 4.5" strokeLinecap="round" />
    </svg>
  );
}

function CalcIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current"
      strokeWidth="2"
    >
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8.5 7.5h7M8.5 12h2M13.5 12h2M8.5 16h2M13.5 16h2" strokeLinecap="round" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="3" />
      <path
        d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Fixed bottom navigation bar for both solo and coach modes (M13 §C).
 * Hidden on Onboarding, active SessionPage (/sessions/:id), and PrintSchedule.
 */
export function BottomNav({
  mode,
  soloTraineeId,
}: {
  mode: AppMode;
  soloTraineeId?: string | null;
}) {
  const { t } = useI18n();
  const [location] = useLocation();

  const tabs: NavTab[] =
    mode === 'solo'
      ? [
          {
            href: '/',
            label: t('nav.today'),
            active: location === '/',
            icon: <TodayIcon />,
          },
          {
            href: '/programs',
            label: t('nav.programs'),
            active:
              location === '/programs' ||
              location.startsWith('/programs/') ||
              location.startsWith('/templates') ||
              location.startsWith('/tools/') ||
              location.endsWith('/programs/wizard'),
            icon: <ProgramsIcon />,
          },
          {
            href: soloTraineeId ? `/trainees/${soloTraineeId}/analysis` : '/analysis',
            label: t('nav.analysis'),
            active:
              location === '/analysis' ||
              location.endsWith('/analysis') ||
              location.includes('/progress'),
            icon: <AnalysisIcon />,
          },
          {
            href: '/settings',
            label: t('nav.settings'),
            active: location === '/settings' || location === '/exercises',
            icon: <SettingsIcon />,
          },
        ]
      : [
          {
            href: '/',
            label: t('nav.trainees'),
            active: location === '/' || location.startsWith('/trainees/'),
            icon: <TraineesIcon />,
          },
          {
            href: '/templates',
            label: t('nav.templates'),
            active: location === '/templates' || location.startsWith('/templates/'),
            icon: <ProgramsIcon />,
          },
          {
            href: '/tools/1rm',
            label: t('nav.calculator'),
            active: location.startsWith('/tools/'),
            icon: <CalcIcon />,
          },
          {
            href: '/settings',
            label: t('nav.settings'),
            active: location === '/settings' || location === '/exercises',
            icon: <SettingsIcon />,
          },
        ];

  return (
    <nav
      aria-label={t('nav.main')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--line)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <div className="mx-auto grid min-h-14 max-w-3xl grid-cols-4">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? 'page' : undefined}
            className={`flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${
              tab.active
                ? 'font-bold text-[var(--accent)]'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            {tab.icon}
            <span className="max-w-full truncate leading-tight">{tab.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
