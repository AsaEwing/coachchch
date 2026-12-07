// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { positionLabel } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import type { Session } from '../../domain/schema/session';
import { formatDate, formatNumber, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';

const PAGE_SIZE = 20;

/** Pre-index program/week/day positions for O(1) lookup per session row. */
function buildDayLabelMap(programs: readonly Program[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of programs) {
    for (const w of p.weeks) {
      for (const d of w.days) {
        map.set(
          `${p.id}:${w.id}:${d.id}`,
          positionLabel({ weekIndex: w.index, dayIndex: d.index }),
        );
      }
    }
  }
  return map;
}

/** Past sessions, newest first, paginated for large histories (§5.5 PR-3, §12). */
export function SessionHistory({
  sessions,
  programs,
}: {
  sessions: readonly Session[];
  programs: readonly Program[];
}) {
  const { t, locale } = useI18n();
  const [limit, setLimit] = useState(PAGE_SIZE);

  const dayLabels = useMemo(() => buildDayLabelMap(programs), [programs]);
  const list = useMemo(
    () =>
      sessions
        .filter((s) => !s.deletedAt)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [sessions],
  );
  const visible = list.slice(0, limit);
  const remaining = list.length - visible.length;

  return (
    <section aria-labelledby="session-history" className="flex flex-col gap-2">
      <h3 id="session-history" className="text-lg font-semibold">
        {t('progress.history')}
      </h3>
      {list.length === 0 ? (
        <p className="text-slate-400">{t('progress.noHistory')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {visible.map((s) => {
              let done = 0;
              let total = 0;
              for (const e of s.entries) {
                total += e.sets.length;
                for (const set of e.sets) if (set.completed) done += 1;
              }
              const label =
                s.programId && s.weekId && s.dayId
                  ? (dayLabels.get(`${s.programId}:${s.weekId}:${s.dayId}`) ??
                    s.title ??
                    t('session.free'))
                  : s.title || t('session.free');
              return (
                <li key={s.id}>
                  <Link
                    href={`/sessions/${s.id}`}
                    className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                  >
                    <span className="tabular-nums">{formatDate(s.date, locale)}</span>
                    <span className="font-medium">{label}</span>
                    <span className="ml-auto text-sm text-slate-400">
                      {t(`progress.status.${s.status}`)} ·{' '}
                      {t('progress.sets', {
                        done: formatNumber(done, locale, 0),
                        total: formatNumber(total, locale, 0),
                      })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {remaining > 0 && (
            <Button onClick={() => setLimit((n) => n + PAGE_SIZE)}>
              {t('progress.showMore', { n: formatNumber(remaining, locale, 0) })}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
