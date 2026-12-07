// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { Session } from '../../domain/schema/session';
import type { Trainee } from '../../domain/schema/trainee';
import {
  shouldRememberItem,
  type ParsedWorkout,
  type ResolvedImportItem,
} from '../../domain/text-import';
import { formatDate, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { formatWorkoutWhen } from './format';

export interface ConfirmStepProps {
  mode: 'coach' | 'solo';
  trainees: readonly Trainee[];
  selectedTraineeId: string | null;
  onSelectTrainee: (traineeId: string) => void;
  parsed: ParsedWorkout;
  resolvedDate: string;
  items: readonly ResolvedImportItem[];
  duplicate: Session | null;
  dupChoice: 'keep' | 'skip';
  onChangeDupChoice: (choice: 'keep' | 'skip') => void;
  rememberAliases: boolean;
  onToggleRemember: () => void;
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onCancelSkip: () => void;
}

/** Screen 3: Choose target trainee (auto in solo), handle duplicates, review summary, and confirm import. */
export function ConfirmStep({
  mode,
  trainees,
  selectedTraineeId,
  onSelectTrainee,
  parsed,
  resolvedDate,
  items,
  duplicate,
  dupChoice,
  onChangeDupChoice,
  rememberAliases,
  onToggleRemember,
  busy,
  error,
  onConfirm,
  onCancelSkip,
}: ConfirmStepProps) {
  const { t, locale } = useI18n();
  const liveTrainees = trainees.filter((tr) => !tr.archived && !tr.deletedAt);
  const selectedTrainee = liveTrainees.find((tr) => tr.id === selectedTraineeId) ?? null;

  const usedIndices = items
    .map((item, idx) => (item.choice.kind !== 'skip' ? idx : -1))
    .filter((idx) => idx >= 0);
  const skippedCount = items.length - usedIndices.length;
  const totalSets = usedIndices.reduce((sum, idx) => sum + parsed.exercises[idx]!.sets.length, 0);
  const newCustomCount = items.filter((item) => item.choice.kind === 'new').length;
  const learnCount = items.filter((item) => shouldRememberItem(item)).length;

  const skipAll = duplicate !== null && dupChoice === 'skip';
  const canImport = !busy && !skipAll && selectedTrainee !== null && usedIndices.length > 0;
  const whenText = formatWorkoutWhen(parsed, resolvedDate, locale, t);

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Target trainee */}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-[var(--text2)]">
          {t('textImport.confirm.importTo')}
        </h3>
        {mode === 'solo' ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-3 text-sm font-medium text-[var(--text)]">
            {selectedTrainee
              ? t('textImport.confirm.soloAuto', { name: selectedTrainee.nickname })
              : t('textImport.confirm.noTrainees')}
          </div>
        ) : liveTrainees.length === 0 ? (
          <p className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--muted)]">
            {t('textImport.confirm.noTrainees')}
          </p>
        ) : (
          <div
            className="flex flex-col gap-2"
            role="radiogroup"
            aria-label={t('textImport.confirm.importTo')}
          >
            {liveTrainees.map((tr) => {
              const selected = tr.id === selectedTraineeId;
              return (
                <button
                  key={tr.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onSelectTrainee(tr.id)}
                  className={`flex min-h-11 w-full cursor-pointer items-center rounded-xl px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    selected
                      ? 'border-2 border-[var(--accent)] bg-[var(--surface)] font-semibold text-[var(--text)]'
                      : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--inset)]'
                  }`}
                >
                  {tr.nickname}
                </button>
              );
            })}
            {!selectedTrainee && (
              <p className="text-xs text-[var(--muted)]">
                {t('textImport.confirm.pickTraineeHint')}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Duplicate warning */}
      {duplicate && (
        <section
          role="alert"
          className="flex flex-col gap-2.5 rounded-xl border border-[var(--warn)] bg-[var(--warn-dim)] p-3 text-[var(--text)]"
        >
          <h3 className="text-sm font-bold">{t('textImport.confirm.dupTitle')}</h3>
          <p className="text-xs leading-relaxed">
            {t('textImport.confirm.dupBody', {
              date: formatDate(duplicate.date, locale),
              title: duplicate.title || parsed.title || t('textImport.untitled'),
              count: duplicate.entries.length,
            })}
          </p>
          <div className="flex gap-2">
            {(['keep', 'skip'] as const).map((opt) => {
              const active = dupChoice === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeDupChoice(opt)}
                  className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    active
                      ? 'bg-[var(--accent)] font-semibold text-[var(--on)]'
                      : 'border border-[var(--line2)] bg-[var(--surface)] text-[var(--text)]'
                  }`}
                >
                  {opt === 'keep'
                    ? t('textImport.confirm.dupKeep')
                    : t('textImport.confirm.dupSkip')}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Summary card */}
      <section className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm">
        <div className="font-bold text-[var(--text)]">
          {parsed.title || t('textImport.untitled')}
        </div>
        <div className="text-xs text-[var(--muted)]">{whenText}</div>
        <dl className="mt-1 flex flex-col gap-1">
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">{t('textImport.confirm.exercisesLabel')}</dt>
            <dd className="font-medium text-[var(--text)]">
              {skippedCount > 0
                ? t('textImport.confirm.exercisesWithSkipped', {
                    used: usedIndices.length,
                    skipped: skippedCount,
                  })
                : t('textImport.confirm.exercisesValue', { used: usedIndices.length })}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">{t('textImport.confirm.setsLabel')}</dt>
            <dd className="font-medium text-[var(--text)]">
              {t('textImport.confirm.setsValue', { count: totalSets })}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">{t('textImport.confirm.newCustomLabel')}</dt>
            <dd className="font-medium text-[var(--text)]">
              {t('textImport.confirm.newCustomValue', { count: newCustomCount })}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">{t('textImport.confirm.rememberCountLabel')}</dt>
            <dd className="font-medium text-[var(--text)]">
              {t('textImport.confirm.rememberCountValue', {
                count: rememberAliases ? learnCount : 0,
              })}
            </dd>
          </div>
        </dl>
      </section>

      {/* Remember aliases checkbox */}
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[var(--text)]">
        <input
          type="checkbox"
          checked={rememberAliases}
          onChange={onToggleRemember}
          className="size-5 shrink-0 accent-[var(--accent)]"
        />
        <span className="flex flex-col font-medium">
          {t('textImport.confirm.rememberTitle')}
          <small className="text-xs font-normal text-[var(--muted)]">
            {t('textImport.confirm.rememberHint')}
          </small>
        </span>
      </label>

      <p className="text-xs text-[var(--muted)]">{t('textImport.confirm.backupNote')}</p>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="pt-2">
        {skipAll ? (
          <Button variant="secondary" onClick={onCancelSkip} className="min-h-12 w-full text-base">
            {t('textImport.confirm.skipCta')}
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={!canImport}
            onClick={onConfirm}
            className="min-h-12 w-full text-base"
          >
            {busy
              ? t('textImport.confirm.importing')
              : t('textImport.confirm.importCta', { count: totalSets })}
          </Button>
        )}
      </div>
    </div>
  );
}
