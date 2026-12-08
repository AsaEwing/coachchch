// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { exerciseName } from '../../domain/library';
import { formatRepsRange } from '../../domain/program-ops';
import type { ProgressionSuggestion } from '../../domain/progression';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { PlannedSet } from '../../domain/schema/program';
import type { LoggedSet, SessionEntry } from '../../domain/schema/session';
import {
  entryIntensityMode,
  summarizeSets,
  type LastPerformance,
  type PrKind,
  type SetRef,
} from '../../domain/session-ops';
import type { WeightUnit } from '../../domain/units';
import { formatShortDate, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { IntensityHelp } from '../../ui/IntensityHelp';
import { Menu, type MenuItem } from '../../ui/Menu';
import type { PickerExercise } from '../exercises/library';
import { LoggedSetRow } from './LoggedSetRow';

function targetSummaryText(plannedSets?: readonly PlannedSet[]): string | null {
  if (!plannedSets) return null;
  const working = plannedSets.filter((s) => s.type !== 'warmup');
  if (working.length === 0) return null;
  const sample = working[0]!.target;
  const parts: string[] = [];
  if (sample.reps) {
    const r = formatRepsRange(sample.reps).replace('-', '–');
    parts.push(`${working.length} × ${r}`);
  } else if (sample.durationSec != null) {
    parts.push(`${working.length} × ${sample.durationSec}s`);
  }
  if (sample.rpe !== null) parts.push(`@ RPE ${sample.rpe}`);
  else if (sample.rir !== null) parts.push(`@ RIR ${sample.rir}`);
  return parts.length > 0 ? parts.join(' ') : null;
}

export function EntryCard({
  entry,
  label,
  exercise,
  original,
  profile,
  defaultUnit,
  plannedSets,
  last,
  next,
  focusedSetId,
  prs,
  suggestion = null,
  reverted = false,
  onRevertProgression,
  onReapplyProgression,
  menu,
  onFocusSet,
  onSetChange,
  onToggle,
  onAddSet,
}: {
  entry: SessionEntry;
  label: string;
  exercise: PickerExercise | undefined;
  original: PickerExercise | undefined;
  profile: EquipmentProfile | null;
  defaultUnit: WeightUnit;
  plannedSets?: readonly PlannedSet[];
  last: LastPerformance | null;
  next: SetRef | null;
  focusedSetId: string | null;
  prs: ReadonlyMap<string, PrKind[]>;
  suggestion?: ProgressionSuggestion | null;
  reverted?: boolean;
  onRevertProgression?: () => void;
  onReapplyProgression?: () => void;
  menu: MenuItem[];
  onFocusSet: (setId: string) => void;
  onSetChange: (setId: string, fn: (set: LoggedSet) => LoggedSet) => void;
  onToggle: (set: LoggedSet) => void;
  onAddSet: () => void;
}) {
  const { t, locale } = useI18n();
  const [helpOpen, setHelpOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const name = exercise ? exerciseName(exercise, locale) : entry.exerciseId;
  const loadType = exercise?.loadType ?? 'load';
  const intensityMode = entryIntensityMode(entry, plannedSets);

  const workingSets = entry.sets.filter((s) => s.type !== 'warmup');
  const completedWorking = workingSets.filter((s) => s.completed).length;
  const unit: WeightUnit =
    entry.sets.find((s) => s.actual.load)?.actual.load?.unit ??
    entry.sets.find((s) => s.target?.load)?.target?.load?.unit ??
    profile?.unit ??
    defaultUnit;

  const targetSummary = targetSummaryText(plannedSets);
  const lastText = last
    ? t('session.lastShort', {
        date: formatShortDate(last.date, locale),
        sets: summarizeSets(last.sets),
      })
    : t('session.firstTime');
  const subtitle = targetSummary
    ? `${lastText} · ${t('session.goalSummary', { summary: targetSummary })}`
    : lastText;

  const gridCols =
    intensityMode !== 'none'
      ? 'grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_56px_44px]'
      : 'grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_44px]';

  const intensityHeader = intensityMode === 'rir' ? 'RIR' : 'RPE';
  const workingNumbers: number[] = [];
  let workingSeq = 0;
  for (const s of entry.sets) {
    if (s.type !== 'warmup') workingSeq += 1;
    workingNumbers.push(workingSeq);
  }

  const eligibleIndexById = new Map<string, number>();
  suggestion?.eligiblePlannedSetIds.forEach((pid, i) => eligibleIndexById.set(pid, i));

  const badgeLabel = !suggestion
    ? null
    : reverted
      ? t('progression.badge.reverted')
      : suggestion.kind === 'increase-load' && suggestion.deltaDisplay
        ? t('progression.badge.increaseLoad', {
            delta: suggestion.deltaDisplay.value,
            unit: suggestion.deltaDisplay.unit,
          })
        : suggestion.kind === 'warn-below-min'
          ? t('progression.badge.warnBelowMin')
          : t('progression.badge.increaseReps');

  const badgePillClass = !suggestion
    ? ''
    : reverted
      ? 'border border-[var(--line)] bg-transparent text-[var(--muted)]'
      : suggestion.kind === 'warn-below-min'
        ? 'border border-[var(--warn)] bg-[var(--warn-dim)] text-[var(--text)]'
        : 'border border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--text)]';

  const reasonText = !suggestion
    ? ''
    : reverted
      ? t('progression.reason.reverted')
      : t(suggestion.reasonKey, suggestion.reasonParams);

  return (
    <li
      className={`flex flex-col gap-2 rounded-xl bg-[var(--surface)] p-3 ${entry.supersetGroup ? 'border-l-4 border-[var(--accent)]' : ''}`}
    >
      <div className="flex items-center gap-1.5">
        {label && (
          <span className="shrink-0 rounded bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--on)]">
            {label}
          </span>
        )}
        <h3 className="min-w-0 flex-1 truncate text-base font-semibold text-[var(--text)]">
          {name}
        </h3>
        {suggestion && badgeLabel && (
          <button
            type="button"
            aria-expanded={reasonOpen}
            onClick={() => setReasonOpen((o) => !o)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap tabular-nums ${badgePillClass}`}
            >
              {badgeLabel}
            </span>
          </button>
        )}
        <span className="shrink-0 text-xs font-medium text-[var(--muted)] tabular-nums">
          {t('session.completedCount', { done: completedWorking, total: workingSets.length })}
        </span>
        <Menu label={`${t('common.more')}：${name}`} items={menu} />
      </div>

      {suggestion && reasonOpen && (
        <div
          role="region"
          aria-label={badgeLabel ?? name}
          className="flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--inset)] p-3 text-sm leading-relaxed text-[var(--text)]"
        >
          <p>{reasonText}</p>
          <div className="flex gap-2">
            {(reverted ? onReapplyProgression : onRevertProgression) && (
              <Button
                className="flex-1"
                onClick={() => {
                  if (reverted) onReapplyProgression?.();
                  else onRevertProgression?.();
                  setReasonOpen(false);
                }}
              >
                {reverted ? t('progression.action.reapply') : t('progression.action.revert')}
              </Button>
            )}
            <Button variant="primary" className="flex-1" onClick={() => setReasonOpen(false)}>
              {t('progression.action.ok')}
            </Button>
          </div>
        </div>
      )}

      {entry.substitutedFrom && (
        <p className="text-xs text-amber-200">
          {t('session.replacedFrom', {
            name: original ? exerciseName(original, locale) : entry.substitutedFrom,
          })}
        </p>
      )}

      <p className="truncate text-xs text-slate-400">{subtitle}</p>

      <div
        className={`grid ${gridCols} items-center gap-1.5 text-center text-xs font-medium text-slate-400`}
      >
        <span>{t('set.colSet')}</span>
        <span>
          {loadType === 'distance' ? t('set.distance') : `${t('set.colWeight')} (${unit})`}
        </span>
        <span>
          {loadType === 'time' || loadType === 'distance' ? t('set.duration') : t('set.colReps')}
        </span>
        {intensityMode !== 'none' && (
          <button
            type="button"
            data-touch-exception="intensity-help"
            aria-expanded={helpOpen}
            aria-label={t('intensity.helpLabel', { mode: intensityHeader })}
            onClick={() => setHelpOpen((o) => !o)}
            className="inline-flex h-9 w-full items-center justify-center gap-0.5 rounded-md text-xs font-medium text-sky-200 hover:bg-slate-700/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            {intensityHeader} ⓘ
          </button>
        )}
        <span aria-hidden="true">✓</span>
      </div>

      {helpOpen && intensityMode !== 'none' && <IntensityHelp />}

      <ol className="flex flex-col gap-1.5">
        {entry.sets.map((s, idx) => {
          const wi = s.plannedSetId ? eligibleIndexById.get(s.plannedSetId) : undefined;
          const activeSug = suggestion && !reverted && !s.completed && wi !== undefined;
          const loadDiffers =
            activeSug &&
            (suggestion.load.value !== suggestion.previousLoad.value ||
              suggestion.load.unit !== suggestion.previousLoad.unit);
          const highlightLoad = Boolean(
            loadDiffers &&
            s.actual.load !== null &&
            s.actual.load.value === suggestion.load.value &&
            s.actual.load.unit === suggestion.load.unit,
          );
          const sugRep = activeSug ? suggestion.reps[wi] : undefined;
          const prevRep = activeSug ? suggestion.previousReps[wi] : undefined;
          const highlightReps = Boolean(
            activeSug && sugRep !== undefined && sugRep !== prevRep && s.actual.reps === sugRep,
          );

          return (
            <LoggedSetRow
              key={s.id}
              set={s}
              displayNumber={workingNumbers[idx] ?? idx + 1}
              loadType={loadType}
              profile={profile}
              defaultUnit={defaultUnit}
              intensityMode={intensityMode}
              isNext={next?.entryId === entry.id && next.setId === s.id}
              isFocused={focusedSetId === s.id}
              prs={prs.get(s.id)}
              highlightLoad={highlightLoad}
              highlightReps={highlightReps}
              onFocusRow={() => onFocusSet(s.id)}
              onChange={(fn) => onSetChange(s.id, fn)}
              onToggle={() => onToggle(s)}
            />
          );
        })}
      </ol>

      <Button onClick={onAddSet} className="w-full">
        ＋ {t('set.addShort')}
      </Button>
    </li>
  );
}
