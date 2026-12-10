// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { exerciseName, flattenAliases } from '../../domain/library';
import { planMergeCustomExercise, rankMergeTargets } from '../../domain/merge-custom-exercise';
import { Equipment } from '../../domain/schema/library';
import { useI18n } from '../../i18n';
import { equipmentKey } from '../../i18n/vocabulary';
import type { Repository, SaveOutcome } from '../../storage';
import { downloadBackup } from '../app/backup';
import { useRepo } from '../app/repo';
import { useLibrary } from './library';

type Step = 'pick' | 'preview';

const SUGGESTED_LIMIT = 10;
const SEARCH_LIMIT = 40;

export interface MergeCustomExercisePageProps {
  exerciseId: string;
  /** Test seam for pre-merge backup download; defaults to `downloadBackup`. */
  exportBackup?: (repo: Repository) => Promise<SaveOutcome>;
}

/** Two-step flow (pick library target -> preview & execute) to merge a custom exercise into a library exercise. */
export function MergeCustomExercisePage({
  exerciseId,
  exportBackup = downloadBackup,
}: MergeCustomExercisePageProps) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const { status, exercises, byId } = useLibrary();

  const customExercises = useLiveQuery(() => repo.list('customExercises'), [repo]);
  const sessions = useLiveQuery(() => repo.list('sessions'), [repo]);
  const programs = useLiveQuery(() => repo.list('programs'), [repo]);
  const importAliases = useLiveQuery(() => repo.list('importAliases'), [repo]);
  const trainees = useLiveQuery(() => repo.list('trainees'), [repo]);
  const customOrigins = useLiveQuery(() => repo.getCustomExerciseOrigins(), [repo]);

  const [step, setStep] = useState<Step>('pick');
  const [query, setQuery] = useState('');
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const customRecord = useMemo(
    () => (customExercises ?? []).find((e) => e.id === exerciseId) ?? null,
    [customExercises, exerciseId],
  );

  const trimmedQuery = query.trim();
  const rankedTargets = useMemo(() => {
    if (!customRecord) return [];
    return rankMergeTargets(customRecord, exercises, {
      query: trimmedQuery || undefined,
      limit: trimmedQuery ? SEARCH_LIMIT : SUGGESTED_LIMIT,
    });
  }, [customRecord, exercises, trimmedQuery]);

  const targetExercise = selectedTargetId ? byId.get(selectedTargetId) : undefined;

  const plan = useMemo(() => {
    if (
      !customRecord ||
      !selectedTargetId ||
      !customExercises ||
      !sessions ||
      !programs ||
      !importAliases ||
      !trainees ||
      !customOrigins
    ) {
      return null;
    }
    return planMergeCustomExercise({
      customExerciseId: customRecord.id,
      targetExerciseId: selectedTargetId,
      customExercises,
      sessions,
      programs,
      importAliases,
      trainees,
      customExerciseOrigins: customOrigins,
    });
  }, [
    customRecord,
    selectedTargetId,
    customExercises,
    sessions,
    programs,
    importAliases,
    trainees,
    customOrigins,
  ]);

  if (
    status === 'loading' ||
    customExercises === undefined ||
    sessions === undefined ||
    programs === undefined ||
    importAliases === undefined ||
    trainees === undefined ||
    customOrigins === undefined
  ) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }

  if (!customRecord) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        <p className="text-sm text-[var(--muted)]">{t('mergeCustom.notMergeable')}</p>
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

  const customName = exerciseName(customRecord, locale);
  const targetName = targetExercise
    ? exerciseName(targetExercise, locale)
    : (selectedTargetId ?? '');

  function handleBack() {
    setError('');
    if (step === 'preview') {
      setStep('pick');
    } else {
      navigate(`/exercises/${encodeURIComponent(exerciseId)}`);
    }
  }

  function pickTarget(id: string) {
    setSelectedTargetId(id);
    setError('');
    setStep('preview');
  }

  async function handleMerge() {
    if (!customRecord || !selectedTargetId) return;
    setBusy(true);
    setError('');
    // Core rule 5: auto-download a backup first; abort without DB writes if cancelled or failed.
    let outcome: SaveOutcome;
    try {
      outcome = await exportBackup(repo);
    } catch {
      setError(t('mergeCustom.error.backupFailed'));
      setBusy(false);
      return;
    }
    if (outcome === 'cancelled') {
      setError(t('mergeCustom.error.backupCancelled'));
      setBusy(false);
      return;
    }

    try {
      await repo.mergeCustomExercise(customRecord.id, selectedTargetId);
      navigate(`/exercises/${encodeURIComponent(selectedTargetId)}?merged=1`, { replace: true });
    } catch {
      setError(t('mergeCustom.error.mergeFailed'));
      setBusy(false);
    }
  }

  const headTitle = t(`mergeCustom.title.${step}`);
  const headSub = t(`mergeCustom.sub.${step}`);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 p-4 pb-8">
      <div className="flex items-center gap-2 border-b border-[var(--line)] pb-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label={t('common.back')}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg text-[var(--text)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold text-[var(--text)]">{headTitle}</h2>
          <p className="truncate text-xs text-[var(--muted)]">{headSub}</p>
        </div>
      </div>

      {step === 'pick' && (
        <div className="flex flex-col gap-2.5">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('mergeCustom.pick.searchPlaceholder')}
            aria-label={t('mergeCustom.pick.searchPlaceholder')}
            className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--inset)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          />

          <p className="text-xs font-medium text-[var(--muted)]">
            {trimmedQuery ? t('mergeCustom.pick.searchResults') : t('mergeCustom.pick.suggested')}
          </p>

          {rankedTargets.length === 0 ? (
            <p className="py-4 text-sm text-[var(--muted)]">{t('mergeCustom.pick.noMatches')}</p>
          ) : (
            <div className="flex flex-col gap-2" role="radiogroup" aria-label={headTitle}>
              {rankedTargets.map(({ exercise: cand, best }) => {
                const selected = selectedTargetId === cand.id;
                const candName = exerciseName(cand, locale);
                const eqList =
                  cand.equipment.length > 0
                    ? cand.equipment
                        .map((eq) => {
                          const parsed = Equipment.safeParse(eq);
                          return parsed.success ? t(equipmentKey(parsed.data)) : eq;
                        })
                        .join('、')
                    : t('exerciseDetail.equipmentUnset');
                const candAliases = flattenAliases(cand.aliases);
                const meta =
                  candAliases.length > 0
                    ? `${eqList} · ${t('mergeCustom.pick.aliasMeta', { aliases: candAliases.join('、') })}`
                    : eqList;

                return (
                  <button
                    key={cand.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => pickTarget(cand.id)}
                    className={`flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-2xl bg-[var(--surface)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                      selected ? 'border-2 border-[var(--accent)]' : 'border border-[var(--line)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-5 shrink-0 rounded-full ${
                        selected
                          ? 'border-[6px] border-[var(--accent)]'
                          : 'border-2 border-[var(--line2)]'
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[var(--text)]">{candName}</span>
                        {best && (
                          <span className="rounded-full bg-[var(--accent-dim)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-hi)]">
                            {t('mergeCustom.pick.bestBadge')}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">
                        {meta}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 'preview' && plan && (
        <div className="flex flex-col gap-3">
          <section className="flex flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
            <div className="text-sm">
              <strong className="text-[var(--text)]">{customName}</strong>{' '}
              <span className="text-[var(--muted)]">→</span>{' '}
              <strong className="text-[var(--accent-hi)]">{targetName}</strong>
            </div>
            <div className="h-px bg-[var(--line)]" />
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text2)]">{t('mergeCustom.preview.sessions')}</span>
              <span className="font-bold text-[var(--text)] tabular-nums">
                {t('mergeCustom.preview.sessionsValue', { count: plan.preview.sessionCount })}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text2)]">{t('mergeCustom.preview.programs')}</span>
              <span className="font-bold text-[var(--text)] tabular-nums">
                {t('mergeCustom.preview.programsValue', { count: plan.preview.programCount })}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text2)]">{t('mergeCustom.preview.aliases')}</span>
              <span className="font-bold text-[var(--text)] tabular-nums">
                {t('mergeCustom.preview.aliasesValue', { count: plan.preview.importAliasCount })}
              </span>
            </div>
            {plan.preview.traineeCount > 0 && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text2)]">{t('mergeCustom.preview.trainees')}</span>
                <span className="font-bold text-[var(--text)] tabular-nums">
                  {t('mergeCustom.preview.traineesValue', { count: plan.preview.traineeCount })}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text2)]">{t('mergeCustom.preview.e1rm')}</span>
              <span className="font-bold text-[var(--text)]">
                {t('mergeCustom.preview.e1rmValue')}
              </span>
            </div>
          </section>

          {plan.preview.conflicts.length > 0 && (
            <section
              role="note"
              className="flex flex-col gap-1.5 rounded-2xl bg-[var(--warn-dim)] px-3.5 py-3 text-xs text-[var(--text)]"
            >
              <div className="font-bold text-[var(--warn)]">
                {t('mergeCustom.preview.conflictTitle', { count: plan.preview.conflicts.length })}
              </div>
              <ul className="flex flex-col gap-0.5">
                {plan.preview.conflicts.map((cf) => (
                  <li key={cf.sessionId}>
                    · {cf.date} {cf.title ?? t('mergeCustom.preview.conflictUntitled')}
                  </li>
                ))}
              </ul>
              <p className="text-[var(--text2)]">{t('mergeCustom.preview.conflictBody')}</p>
            </section>
          )}

          <p className="rounded-xl bg-[var(--inset)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text2)]">
            {t('mergeCustom.preview.backupNote', { custom: customName, target: targetName })}
          </p>

          {error && (
            <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleMerge()}
            className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? t('mergeCustom.preview.merging') : t('mergeCustom.preview.mergeCta')}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError('');
              setStep('pick');
            }}
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-[var(--line)] bg-transparent px-4 text-sm font-medium text-[var(--text2)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t('mergeCustom.preview.changeTarget')}
          </button>
        </div>
      )}
    </div>
  );
}
