// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { percent, programCompletion } from '../../domain/progress';
import type { Program } from '../../domain/schema/program';
import type { Session } from '../../domain/schema/session';
import { formatPercent, useI18n } from '../../i18n';

/** Days done, completion rate and target rate for each program (§5.5 PR-2). */
export function ProgramCompletion({
  programs,
  sessions,
}: {
  programs: readonly Program[];
  sessions: readonly Session[];
}) {
  const { t, locale } = useI18n();
  const rate = (value: number | null) => (value === null ? '—' : formatPercent(value, locale));
  if (programs.length === 0) return null;
  return (
    <section aria-labelledby="program-completion" className="flex flex-col gap-2">
      <h3 id="program-completion" className="text-lg font-semibold">
        {t('progress.completion')}
      </h3>
      <ul className="flex flex-col gap-2">
        {programs.map((p) => {
          const c = programCompletion(p, sessions);
          return (
            <li key={p.id} className="flex flex-col gap-1 rounded-lg bg-slate-800 px-4 py-2">
              <span className="truncate font-medium">{p.name}</span>
              <span className="flex flex-wrap gap-x-4 text-sm text-slate-300">
                <span>{t('progress.days', { done: c.daysDone, total: c.daysTotal })}</span>
                <span>
                  {t('progress.completedRate')} {rate(percent(c.setsCompleted, c.setsPlanned))}
                </span>
                <span>
                  {t('progress.metRate')} {rate(percent(c.setsMet, c.setsWithTarget))}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
