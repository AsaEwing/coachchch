// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { exerciseName, normalizeForSearch } from '../../domain/library';
import { trainedExercises, weeklyMuscleSets } from '../../domain/progress';
import { formatDate, formatNumber, useI18n } from '../../i18n';
import { TextInput } from '../../ui/Field';
import { useLibrary } from '../exercises/library';
import { todayLocal } from '../trainees/draft';
import { MuscleWeekTable } from './MuscleWeekTable';
import { useTraineeData } from './useTraineeData';

/** A trainee's trained exercises and weekly sets per muscle (§5.5). */
export function ProgressPage({ traineeId }: { traineeId: string }) {
  const { t, locale } = useI18n();
  const { byId } = useLibrary();
  const data = useTraineeData(traineeId);
  const [query, setQuery] = useState('');

  const trainee = data?.trainee ?? null;
  const sessions = data?.sessions;
  const traineeIdKey = trainee?.id;

  const allExercises = useMemo(() => {
    if (!traineeIdKey || !sessions) return [];
    return trainedExercises(sessions, traineeIdKey).map((x) => {
      const e = byId.get(x.exerciseId);
      return { ...x, name: e ? exerciseName(e, locale) : x.exerciseId };
    });
  }, [sessions, traineeIdKey, byId, locale]);

  const muscles = useMemo(() => {
    if (!traineeIdKey || !sessions) return { weeks: [], rows: new Map<string, number[]>() };
    return weeklyMuscleSets(
      sessions,
      traineeIdKey,
      (id) => byId.get(id)?.primaryMuscles ?? [],
      todayLocal(),
    );
  }, [sessions, traineeIdKey, byId]);

  const exercises = useMemo(() => {
    const q = normalizeForSearch(query);
    return q ? allExercises.filter((x) => normalizeForSearch(x.name).includes(q)) : allExercises;
  }, [allExercises, query]);

  if (data === undefined) return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  if (!trainee) return <p className="p-4 text-slate-400">{t('trainee.notFound')}</p>;

  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={`/trainees/${trainee.id}`}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-[var(--text2)] hover:bg-[var(--surface)]"
        >
          ← {trainee.nickname}
        </Link>
        <h2 className="mr-auto text-xl font-semibold">{t('progress.title')}</h2>
        <Link
          href={`/trainees/${trainee.id}/analysis`}
          className="inline-flex min-h-11 items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--inset)]"
        >
          {t('analysis.open')}
        </Link>
      </div>

      <section aria-labelledby="trained-exercises" className="flex flex-col gap-2">
        <h3 id="trained-exercises" className="text-lg font-semibold">
          {t('progress.exercises')}
        </h3>
        <TextInput
          type="search"
          aria-label={t('progress.search')}
          placeholder={t('progress.search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {exercises.length === 0 ? (
          <p className="text-slate-400">{t('progress.noExercises')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {exercises.map((x) => (
              <li key={x.exerciseId}>
                <Link
                  href={`/trainees/${trainee.id}/progress/${encodeURIComponent(x.exerciseId)}`}
                  className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{x.name}</span>
                  <span className="shrink-0 text-sm text-slate-400">
                    {t('progress.lastTrained', {
                      date: formatDate(x.lastDate, locale),
                      n: formatNumber(x.sessions, locale, 0),
                    })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MuscleWeekTable data={muscles} />
    </div>
  );
}
