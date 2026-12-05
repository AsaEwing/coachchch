// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { filterAndSortTrainees, lastSessionDates } from '../../domain/trainee-ops';
import type { Trainee } from '../../domain/schema/trainee';
import { formatDate, useI18n } from '../../i18n';
import { TextInput } from '../../ui/Field';
import { useRepo } from '../app/repo';
import { programsOf, progressLabel, useAllPrograms, useAllSessions } from './hooks';

/** Trainee list with search, recent-first order and program progress (§5.1 ST-3). */
export function TraineeList() {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const trainees = useLiveQuery(() => repo.list('trainees'), [repo]);
  const programs = useAllPrograms();
  const sessions = useAllSessions();
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [, params] = useRoute('/trainees/:id/*?');

  const { active, archived } = useMemo(() => {
    const dates = lastSessionDates(sessions ?? []);
    const sorted = filterAndSortTrainees(trainees ?? [], dates, query);
    return {
      active: sorted.filter((x) => !x.archived).map((x) => ({ trainee: x, last: dates.get(x.id) })),
      archived: sorted
        .filter((x) => x.archived)
        .map((x) => ({ trainee: x, last: dates.get(x.id) })),
    };
  }, [trainees, sessions, query]);

  function progressOf(trainee: Trainee): string | null {
    const current = programsOf(programs ?? [], trainee.id)[0];
    if (!current) return null;
    return progressLabel(current, sessions ?? []) ?? t('program.done');
  }

  if (!trainees) return <p className="p-4 text-slate-400">{t('common.loading')}</p>;

  const row = ({ trainee, last }: { trainee: Trainee; last?: string }) => {
    const progress = progressOf(trainee);
    const selected = params?.id === trainee.id;
    return (
      <li key={trainee.id}>
        <Link
          href={`/trainees/${trainee.id}`}
          aria-current={selected ? 'page' : undefined}
          className={`flex min-h-14 flex-col justify-center rounded-lg px-3 py-2 hover:bg-slate-800 ${selected ? 'bg-slate-800' : ''}`}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">{trainee.nickname}</span>
            {progress && (
              <span className="shrink-0 rounded bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--on)]">
                {progress}
              </span>
            )}
          </span>
          <span className="text-xs text-slate-400">
            {last
              ? `${t('trainee.lastSession')} ${formatDate(last, locale)}`
              : t('trainee.neverTrained')}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('trainee.list')}</h2>
        <Link
          href="/trainees/new"
          className="inline-flex min-h-11 items-center rounded-lg bg-sky-500 px-3 text-sm font-semibold text-slate-950 hover:bg-sky-400"
        >
          {t('trainee.add')}
        </Link>
      </div>
      <TextInput
        type="search"
        aria-label={t('trainee.search')}
        placeholder={t('trainee.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {trainees.length === 0 ? (
        <p className="text-slate-400">{t('trainee.empty')}</p>
      ) : active.length === 0 && archived.length === 0 ? (
        <p className="text-slate-400">{t('trainee.noMatch')}</p>
      ) : (
        <ul className="flex flex-col gap-1">{active.map(row)}</ul>
      )}
      {archived.length > 0 && (
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="size-5 accent-sky-400"
            />
            {t('trainee.showArchived')} ({archived.length})
          </label>
          {showArchived && <ul className="flex flex-col gap-1 opacity-75">{archived.map(row)}</ul>}
        </div>
      )}
    </div>
  );
}
