// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { Link } from 'wouter';
import { positionLabel } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import type { Session } from '../../domain/schema/session';
import { useI18n } from '../../i18n';

/** Where a session sits in its program, e.g. "W2D1", or null for a free session. */
function sessionLabel(session: Session, programs: readonly Program[]): string | null {
  const program = programs.find((p) => p.id === session.programId);
  const week = program?.weeks.find((w) => w.id === session.weekId);
  const day = week?.days.find((d) => d.id === session.dayId);
  return week && day ? positionLabel({ weekIndex: week.index, dayIndex: day.index }) : null;
}

/** Past sessions, newest first (§5.5 PR-3). */
export function SessionHistory({
  sessions,
  programs,
}: {
  sessions: readonly Session[];
  programs: readonly Program[];
}) {
  const { t } = useI18n();
  const list = sessions
    .filter((s) => !s.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return (
    <section aria-labelledby="session-history" className="flex flex-col gap-2">
      <h3 id="session-history" className="text-lg font-semibold">
        {t('progress.history')}
      </h3>
      {list.length === 0 ? (
        <p className="text-slate-400">{t('progress.noHistory')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((s) => {
            const sets = s.entries.flatMap((e) => e.sets);
            return (
              <li key={s.id}>
                <Link
                  href={`/sessions/${s.id}`}
                  className="flex min-h-12 items-center gap-3 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                >
                  <span className="tabular-nums">{s.date}</span>
                  <span className="font-medium">
                    {sessionLabel(s, programs) ?? t('session.free')}
                  </span>
                  <span className="ml-auto text-sm text-slate-400">
                    {t(`progress.status.${s.status}`)} ·{' '}
                    {t('progress.sets', {
                      done: sets.filter((x) => x.completed).length,
                      total: sets.length,
                    })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
