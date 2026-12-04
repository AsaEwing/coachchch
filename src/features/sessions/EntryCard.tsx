// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { Estimate } from '../../domain/e1rm';
import { exerciseName } from '../../domain/library';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { LoggedSet, SessionEntry } from '../../domain/schema/session';
import {
  summarizeSets,
  type LastPerformance,
  type PrKind,
  type SetRef,
} from '../../domain/session-ops';
import type { WeightUnit } from '../../domain/units';
import { formatDate, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Menu, type MenuItem } from '../../ui/Menu';
import type { PickerExercise } from '../exercises/library';
import { LoggedSetRow } from './LoggedSetRow';

export function EntryCard({
  entry,
  label,
  exercise,
  original,
  profile,
  defaultUnit,
  last,
  next,
  prs,
  e1rms,
  menu,
  onSetChange,
  onToggle,
  onRemoveSet,
  onAddSet,
}: {
  entry: SessionEntry;
  label: string;
  exercise: PickerExercise | undefined;
  original: PickerExercise | undefined;
  profile: EquipmentProfile | null;
  defaultUnit: WeightUnit;
  last: LastPerformance | null;
  next: SetRef | null;
  prs: ReadonlyMap<string, PrKind[]>;
  e1rms: ReadonlyMap<string, Estimate>;
  menu: MenuItem[];
  onSetChange: (setId: string, fn: (set: LoggedSet) => LoggedSet) => void;
  onToggle: (set: LoggedSet) => void;
  onRemoveSet: (setId: string) => void;
  onAddSet: () => void;
}) {
  const { t, locale } = useI18n();
  const name = exercise ? exerciseName(exercise, locale) : entry.exerciseId;
  return (
    <li
      className={`flex flex-col gap-2 rounded-xl bg-slate-800/60 p-3 ${entry.supersetGroup ? 'border-l-4 border-sky-500' : ''}`}
    >
      <div className="flex items-center gap-2">
        {label && (
          <span className="rounded bg-sky-500/20 px-2 py-0.5 text-sm font-semibold text-sky-200">
            {label}
          </span>
        )}
        <h3 className="min-w-0 flex-1 truncate font-medium">{name}</h3>
        <Menu label={`${t('common.more')}：${name}`} items={menu} />
      </div>
      {entry.substitutedFrom && (
        <p className="text-xs text-amber-200">
          {t('session.replacedFrom', {
            name: original ? exerciseName(original, locale) : entry.substitutedFrom,
          })}
        </p>
      )}
      <p className="text-xs text-slate-400">
        {last
          ? t('session.last', {
              date: formatDate(last.date, locale),
              sets: summarizeSets(last.sets),
            })
          : t('session.noLast')}
      </p>
      <ol className="flex flex-col gap-2">
        {entry.sets.map((s, i) => (
          <LoggedSetRow
            key={s.id}
            set={s}
            index={i + 1}
            loadType={exercise?.loadType ?? 'load'}
            profile={profile}
            defaultUnit={defaultUnit}
            isNext={next?.entryId === entry.id && next.setId === s.id}
            prs={prs.get(s.id)}
            e1rm={e1rms.get(s.id)}
            onChange={(fn) => onSetChange(s.id, fn)}
            onToggle={() => onToggle(s)}
            onRemove={() => onRemoveSet(s.id)}
          />
        ))}
      </ol>
      <Button onClick={onAddSet}>＋ {t('set.add')}</Button>
    </li>
  );
}
