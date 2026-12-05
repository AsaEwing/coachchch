// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { exerciseName } from '../../domain/library';
import { formatRepsRange } from '../../domain/program-ops';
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
  menu: MenuItem[];
  onFocusSet: (setId: string) => void;
  onSetChange: (setId: string, fn: (set: LoggedSet) => LoggedSet) => void;
  onToggle: (set: LoggedSet) => void;
  onAddSet: () => void;
}) {
  const { t, locale } = useI18n();
  const [helpOpen, setHelpOpen] = useState(false);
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

  return (
    <li
      className={`flex flex-col gap-2 rounded-xl bg-[var(--surface)] p-3 ${entry.supersetGroup ? 'border-l-4 border-[var(--accent)]' : ''}`}
    >
      <div className="flex items-center gap-2">
        {label && (
          <span className="shrink-0 rounded bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--on)]">
            {label}
          </span>
        )}
        <h3 className="min-w-0 flex-1 truncate text-base font-semibold text-[var(--text)]">
          {name}
        </h3>
        <span className="shrink-0 text-xs font-medium text-[var(--muted)] tabular-nums">
          {t('session.completedCount', { done: completedWorking, total: workingSets.length })}
        </span>
        <Menu label={`${t('common.more')}：${name}`} items={menu} />
      </div>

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
        {entry.sets.map((s, idx) => (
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
            onFocusRow={() => onFocusSet(s.id)}
            onChange={(fn) => onSetChange(s.id, fn)}
            onToggle={() => onToggle(s)}
          />
        ))}
      </ol>

      <Button onClick={onAddSet} className="w-full">
        ＋ {t('set.addShort')}
      </Button>
    </li>
  );
}
