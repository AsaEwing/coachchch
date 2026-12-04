// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { Link } from 'wouter';
import { exerciseName, normalizeForSearch } from '../../domain/library';
import { trainedExercises, weeklyMuscleSets } from '../../domain/progress';
import { useI18n } from '../../i18n';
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

  if (data === undefined) return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  const { trainee, sessions } = data;
  if (!trainee) return <p className="p-4 text-slate-400">{t('trainee.notFound')}</p>;

  const q = normalizeForSearch(query);
  const exercises = trainedExercises(sessions, trainee.id)
    .map((x) => {
      const e = byId.get(x.exerciseId);
      return { ...x, name: e ? exerciseName(e, locale) : x.exerciseId };
    })
    .filter((x) => !q || normalizeForSearch(x.name).includes(q));
  const muscles = weeklyMuscleSets(
    sessions,
    trainee.id,
    (id) => byId.get(id)?.primaryMuscles ?? [],
    todayLocal(),
  );

  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={`/trainees/${trainee.id}`}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          ← {trainee.nickname}
        </Link>
        <h2 className="text-xl font-semibold">{t('progress.title')}</h2>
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
                  className="flex min-h-12 items-center gap-3 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{x.name}</span>
                  <span className="shrink-0 text-sm text-slate-400">
                    {t('progress.lastTrained', { date: x.lastDate, n: x.sessions })}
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
