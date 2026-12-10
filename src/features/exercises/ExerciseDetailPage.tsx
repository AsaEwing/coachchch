// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { exerciseName, flattenAliases } from '../../domain/library';
import { Equipment, Muscle } from '../../domain/schema/library';
import { summarizeSets } from '../../domain/session-ops';
import { useI18n } from '../../i18n';
import { equipmentKey, muscleKey } from '../../i18n/vocabulary';
import { Dialog } from '../../ui/Dialog';
import { useRepo } from '../app/repo';
import { CustomExerciseForm } from './CustomExerciseForm';
import { useLibrary } from './library';

/** Exercise detail page for both built-in library exercises and custom exercises (§5.2 EX-7). */
export function ExerciseDetailPage({ exerciseId }: { exerciseId: string }) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const search = useSearch();
  const { status, byId } = useLibrary();

  const customExercises = useLiveQuery(() => repo.list('customExercises'), [repo]);
  const sessions = useLiveQuery(() => repo.list('sessions'), [repo]);
  const programs = useLiveQuery(() => repo.list('programs'), [repo]);
  const customOrigins = useLiveQuery(() => repo.getCustomExerciseOrigins(), [repo]);
  const [editing, setEditing] = useState(false);

  const exercise = byId.get(exerciseId);
  const customRecord = useMemo(
    () => (customExercises ?? []).find((e) => e.id === exerciseId) ?? null,
    [customExercises, exerciseId],
  );

  const matchingSessions = useMemo(() => {
    if (!sessions) return [];
    return sessions
      .filter((s) => s.entries.some((e) => e.exerciseId === exerciseId))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [sessions, exerciseId]);

  const matchingProgramCount = useMemo(() => {
    if (!programs) return 0;
    return programs.filter((p) =>
      p.weeks.some((w) =>
        w.days.some((d) => d.slots.some((slot) => slot.exerciseId === exerciseId)),
      ),
    ).length;
  }, [programs, exerciseId]);

  const mergedBanner = useMemo(() => new URLSearchParams(search).get('merged') === '1', [search]);

  if (
    status === 'loading' ||
    customExercises === undefined ||
    sessions === undefined ||
    programs === undefined ||
    customOrigins === undefined
  ) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }

  if (!exercise) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        <p className="text-sm text-[var(--muted)]">{t('exerciseDetail.notFound')}</p>
        <div>
          <Link
            href="/exercises"
            className="inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('exerciseDetail.backToLibrary')}
          </Link>
        </div>
      </div>
    );
  }

  const displayName = exerciseName(exercise, locale);
  const otherName = locale === 'zh-TW' ? exercise.name.en : exercise.name['zh-TW'];
  const eqText =
    exercise.equipment.length > 0
      ? exercise.equipment
          .map((eq) => {
            const parsed = Equipment.safeParse(eq);
            return parsed.success ? t(equipmentKey(parsed.data)) : eq;
          })
          .join('、')
      : t('exerciseDetail.equipmentUnset');
  const originSource = exercise.custom ? customOrigins[exercise.id] : undefined;
  const originText = originSource
    ? t(`exerciseDetail.origin.${originSource}`)
    : t('exerciseDetail.origin.manual');
  const aliases = flattenAliases(exercise.aliases);
  const instructions =
    locale === 'zh-TW'
      ? (exercise.instructions?.['zh-TW'] ?? exercise.instructions?.en ?? [])
      : (exercise.instructions?.en ?? exercise.instructions?.['zh-TW'] ?? []);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 p-4 pb-8">
      <div className="flex items-center gap-2 border-b border-[var(--line)] pb-3">
        <button
          type="button"
          onClick={() => navigate('/exercises')}
          aria-label={t('common.back')}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg text-[var(--text)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold text-[var(--text)]">{displayName}</h2>
          <p className="truncate text-xs text-[var(--muted)]">
            {exercise.custom ? t('exerciseDetail.sub.custom') : t('exerciseDetail.sub.library')}
          </p>
        </div>
      </div>

      {mergedBanner && (
        <div
          role="status"
          className="rounded-xl bg-[var(--ok)] px-3.5 py-3 text-sm font-semibold text-[var(--on)]"
        >
          {t('exerciseDetail.mergedToast', { name: displayName })}
        </div>
      )}

      <section className="flex flex-col gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold text-[var(--text)]">{displayName}</span>
          {exercise.custom && (
            <span className="rounded-full bg-[var(--warn-dim)] px-2 py-0.5 text-xs font-semibold text-[var(--warn)]">
              {t('picker.custom')}
            </span>
          )}
        </div>
        {otherName && otherName !== displayName && (
          <p className="text-xs text-[var(--muted)]">{otherName}</p>
        )}
        <p className="text-xs text-[var(--muted)]">
          {exercise.custom
            ? `${t('exerciseDetail.originLabel', { origin: originText })} · ${t('exerciseDetail.equipmentLabel', { equipment: eqText })}`
            : `${t('exerciseDetail.libraryTag')} · ${t('exerciseDetail.equipmentLabel', { equipment: eqText })}`}
        </p>
        {exercise.primaryMuscles.length > 0 && (
          <p className="text-xs text-[var(--muted)]">
            {exercise.primaryMuscles
              .map((m) => {
                const parsed = Muscle.safeParse(m);
                return parsed.success ? t(muscleKey(parsed.data)) : m;
              })
              .join('、')}
          </p>
        )}
        {aliases.length > 0 && (
          <p className="text-xs text-[var(--muted)]">
            {t('exerciseDetail.aliasesLabel', { aliases: aliases.join('、') })}
          </p>
        )}
        <p className="text-xs text-[var(--text2)]">
          {t('exerciseDetail.usage', {
            sessions: matchingSessions.length,
            programs: matchingProgramCount,
          })}
        </p>
      </section>

      {exercise.custom && (
        <>
          <div className="rounded-xl bg-[var(--accent-dim)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text2)]">
            {t('exerciseDetail.mergeHint')}
          </div>
          <Link
            href={`/exercises/${encodeURIComponent(exercise.id)}/merge`}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-[var(--accent)] bg-transparent px-4 text-sm font-bold text-[var(--accent-hi)] hover:bg-[var(--accent-dim)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('exerciseDetail.mergeCta')}
          </Link>
          {customRecord && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-[var(--line)] bg-transparent px-4 text-sm font-medium text-[var(--text2)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {t('exerciseDetail.editCta')}
            </button>
          )}
        </>
      )}

      <section className="flex flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
        <h3 className="text-sm font-semibold text-[var(--text)]">
          {t('exerciseDetail.historyTitle', { count: matchingSessions.length })}
        </h3>
        {matchingSessions.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">{t('exerciseDetail.historyEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {matchingSessions.slice(0, 20).map((s) => {
              const sets = s.entries
                .filter((e) => e.exerciseId === exerciseId)
                .flatMap((e) => e.sets)
                .filter((set) => set.completed);
              const summary =
                sets.length > 0
                  ? summarizeSets(sets)
                  : t('exerciseDetail.setsCount', {
                      count: s.entries
                        .filter((e) => e.exerciseId === exerciseId)
                        .reduce((acc, e) => acc + e.sets.length, 0),
                    });
              return (
                <li key={s.id}>
                  <Link
                    href={`/sessions/${s.id}`}
                    className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <span className="font-medium text-[var(--text)]">
                      {s.date}
                      {s.title ? ` · ${s.title}` : ''}
                    </span>
                    <span className="text-[var(--muted)] tabular-nums">{summary}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {instructions.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            {t('exerciseDetail.instructionsTitle')}
          </h3>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-xs leading-relaxed text-[var(--text2)]">
            {instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </section>
      )}

      {customRecord && (
        <Dialog open={editing} onOpenChange={setEditing} title={t('exerciseDetail.editTitle')}>
          <CustomExerciseForm
            existing={customRecord}
            onCancel={() => setEditing(false)}
            onCreated={() => setEditing(false)}
          />
        </Dialog>
      )}
    </div>
  );
}
