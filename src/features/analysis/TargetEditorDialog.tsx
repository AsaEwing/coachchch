// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import {
  DEFAULT_WEEKLY_MUSCLE_TARGETS,
  diffWeeklyTargets,
  MUSCLE_GROUPS,
  resolveWeeklyTargets,
  type MuscleGroup,
  type WeeklyMuscleTargets,
} from '../../domain/muscle-volume';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';

type TargetScope = 'trainee' | 'default';

/** Edit weekly set targets for this trainee or as global defaults (M12 A5–A6, 2C). */
export function TargetEditorDialog({
  open,
  onOpenChange,
  settingsTargets,
  traineeTargets,
  onSaveTrainee,
  onSaveDefault,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settingsTargets?: WeeklyMuscleTargets;
  traineeTargets?: WeeklyMuscleTargets;
  onSaveTrainee: (targets: WeeklyMuscleTargets | undefined) => Promise<void>;
  onSaveDefault: (targets: WeeklyMuscleTargets | undefined) => Promise<void>;
}) {
  const { t } = useI18n();
  const [scope, setScope] = useState<TargetScope>('trainee');
  const settingsBaseline = resolveWeeklyTargets(settingsTargets);
  const effectiveInitial = resolveWeeklyTargets(settingsTargets, traineeTargets);
  const [draft, setDraft] = useState<Record<MuscleGroup, number>>(() => ({ ...effectiveInitial }));
  const hasTraineeOverrides =
    traineeTargets !== undefined && Object.keys(traineeTargets).length > 0;

  const baseline = scope === 'trainee' ? settingsBaseline : DEFAULT_WEEKLY_MUSCLE_TARGETS;

  function switchScope(next: TargetScope) {
    setScope(next);
    setDraft(next === 'trainee' ? { ...effectiveInitial } : { ...settingsBaseline });
  }

  function step(group: MuscleGroup, delta: number) {
    setDraft((prev) => ({
      ...prev,
      [group]: Math.max(0, Math.min(40, prev[group] + delta)),
    }));
  }

  async function handleSave() {
    if (scope === 'trainee') {
      await onSaveTrainee(diffWeeklyTargets(draft, settingsBaseline));
    } else {
      await onSaveDefault(diffWeeklyTargets(draft, DEFAULT_WEEKLY_MUSCLE_TARGETS));
    }
    onOpenChange(false);
  }

  async function handleResetTraineeToDefault() {
    await onSaveTrainee(undefined);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('analysis.targetsTitle')}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-[var(--muted)]">{t('analysis.scopeLabel')}</span>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant={scope === 'trainee' ? 'primary' : 'secondary'}
              aria-pressed={scope === 'trainee'}
              onClick={() => switchScope('trainee')}
            >
              {t('analysis.scopeTrainee')}
            </Button>
            <Button
              variant={scope === 'default' ? 'primary' : 'secondary'}
              aria-pressed={scope === 'default'}
              onClick={() => switchScope('default')}
            >
              {t('analysis.scopeDefault')}
            </Button>
          </div>
        </div>

        {scope === 'trainee' && hasTraineeOverrides && (
          <Button variant="ghost" onClick={() => void handleResetTraineeToDefault()}>
            {t('analysis.resetTraineeToDefault')}
          </Button>
        )}

        <ul className="flex max-h-[50dvh] flex-col divide-y divide-[var(--line)] overflow-y-auto pr-1">
          {MUSCLE_GROUPS.map((group) => {
            const name = t(`muscleGroup.${group}`);
            const val = draft[group];
            const base = baseline[group];
            return (
              <li key={group} className="flex min-h-12 items-center gap-2 py-1">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text)]">
                  {name}
                </span>
                {val !== base && (
                  <span className="shrink-0 text-xs text-[var(--warn)]">
                    {t('analysis.defaultHint', { n: base })}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={t('analysis.minusAria', { name })}
                  onClick={() => step(group, -1)}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--inset)] text-base text-[var(--text)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  −
                </button>
                <span className="w-8 shrink-0 text-center text-base font-bold text-[var(--text)] tabular-nums">
                  {val}
                </span>
                <button
                  type="button"
                  aria-label={t('analysis.plusAria', { name })}
                  onClick={() => step(group, 1)}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--inset)] text-base text-[var(--text)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  +
                </button>
              </li>
            );
          })}
        </ul>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button onClick={() => setDraft({ ...baseline })}>{t('analysis.resetBuiltin')}</Button>
          <Button variant="primary" onClick={() => void handleSave()}>
            {t('common.save')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
