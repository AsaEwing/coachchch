// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import {
  resolveWeeklyTargets,
  weeklyMuscleVolume,
  type MuscleGroup,
  type MuscleVolumeItem,
  type MuscleVolumeStatus,
} from '../../domain/muscle-volume';
import { formatNumber, formatShortDate, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { useRepo, useStoredSettings } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { useTraineeData } from '../progress/useTraineeData';
import { todayLocal } from '../trainees/draft';
import { BodyDiagram } from './BodyDiagram';
import { TargetEditorDialog } from './TargetEditorDialog';

const RING_RADIUS = 30;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function statusStroke(status: MuscleVolumeStatus): string {
  switch (status) {
    case 'untrained':
      return 'var(--line2)';
    case 'under':
      return 'var(--warn)';
    case 'met':
      return 'var(--ok)';
    case 'over':
      return 'var(--over)';
  }
}

function statusTextColor(status: MuscleVolumeStatus): string {
  return status === 'untrained' ? 'var(--muted)' : statusStroke(status);
}

/** Weekly muscle-group set volume dashboard with rings, target editor, and anatomy diagram (M12 A). */
export function AnalysisPage({ traineeId }: { traineeId: string }) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const { byId } = useLibrary();
  const data = useTraineeData(traineeId);

  const [weekOffset, setWeekOffset] = useState<0 | -1>(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<MuscleGroup | null>(null);

  const trainee = data?.trainee ?? null;
  const sessions = data?.sessions;
  const traineeIdKey = trainee?.id;
  const today = todayLocal();

  const targets = useMemo(
    () => resolveWeeklyTargets(settings?.weeklyMuscleTargets, trainee?.weeklyMuscleTargets),
    [settings?.weeklyMuscleTargets, trainee?.weeklyMuscleTargets],
  );

  const summary = useMemo(() => {
    if (!traineeIdKey || !sessions) return null;
    return weeklyMuscleVolume({
      sessions,
      traineeId: traineeIdKey,
      today,
      weekOffset,
      targets,
      musclesOf: (id) => {
        const ex = byId.get(id);
        return ex ? { primary: ex.primaryMuscles, secondary: ex.secondaryMuscles } : undefined;
      },
    });
  }, [sessions, traineeIdKey, today, weekOffset, targets, byId]);

  if (data === undefined || !settings) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }
  if (!trainee || !summary) {
    return <p className="p-4 text-[var(--muted)]">{t('trainee.notFound')}</p>;
  }

  const formatSets = (n: number) =>
    Number.isInteger(n) ? formatNumber(n, locale, 0) : formatNumber(n, locale, 1);

  const formatAgo = (item: MuscleVolumeItem) => {
    if (item.daysSinceLastTrained === null) return t('analysis.notTrained4w');
    if (item.daysSinceLastTrained === 0) return t('analysis.today');
    return t('analysis.daysAgo', { n: item.daysSinceLastTrained });
  };

  const selectedItem = selectedGroup
    ? (summary.groups.find((g) => g.group === selectedGroup) ?? null)
    : null;

  const dateRange = `${formatShortDate(summary.start, locale)} – ${formatShortDate(summary.end, locale)}`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <Link
          href={`/trainees/${trainee.id}`}
          aria-label={`${t('common.back')}：${trainee.nickname}`}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-sm text-[var(--text2)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-[var(--text)]">
            {t('analysis.title')}
          </h2>
          <p className="truncate text-xs text-[var(--muted)]">
            {trainee.nickname} · {dateRange}
          </p>
        </div>
        <Button onClick={() => setEditOpen(true)} className="shrink-0">
          {t('analysis.adjustTargets')}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1">
        <button
          type="button"
          aria-pressed={weekOffset === 0}
          onClick={() => setWeekOffset(0)}
          className={`min-h-11 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
            weekOffset === 0
              ? 'bg-[var(--accent)] font-semibold text-[var(--on)]'
              : 'text-[var(--text2)] hover:bg-[var(--inset)]'
          }`}
        >
          {t('analysis.thisWeek')}
        </button>
        <button
          type="button"
          aria-pressed={weekOffset === -1}
          onClick={() => setWeekOffset(-1)}
          className={`min-h-11 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
            weekOffset === -1
              ? 'bg-[var(--accent)] font-semibold text-[var(--on)]'
              : 'text-[var(--text2)] hover:bg-[var(--inset)]'
          }`}
        >
          {t('analysis.lastWeek')}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-sm font-semibold text-[var(--text)]">
          {t('analysis.metSummary', { met: summary.metCount, total: summary.totalGroups })}
        </p>
        <Button
          variant="ghost"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((o) => !o)}
          className="px-2 text-xs text-[var(--text2)] underline underline-offset-4"
        >
          {t('analysis.howCalculated')}
        </Button>
      </div>

      {helpOpen && (
        <div
          role="note"
          className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-xs leading-relaxed text-[var(--text2)]"
        >
          {t('analysis.helpBody')}
        </div>
      )}

      <div className="flex flex-wrap gap-x-3 gap-y-1.5 px-1 text-xs text-[var(--text2)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full border-2 border-[var(--line2)]"
          />
          {t('analysis.status.untrained')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-[var(--warn)]" />
          {t('analysis.status.under')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-[var(--ok)]" />
          {t('analysis.status.met')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-[var(--over)]" />
          {t('analysis.legendOver')}
        </span>
      </div>

      <p className="px-1 text-xs text-[var(--muted)]">{t('analysis.tapHint')}</p>

      <div className="grid grid-cols-3 gap-2">
        {summary.groups.map((item) => {
          const name = t(`muscleGroup.${item.group}`);
          const doneText = formatSets(item.sets);
          const statusLabel = t(`analysis.status.${item.status}`);
          const fill = Math.min(1, item.ratio === Infinity ? 1 : item.ratio) * RING_CIRCUMFERENCE;
          return (
            <button
              key={item.group}
              type="button"
              onClick={() => setSelectedGroup(item.group)}
              className="flex min-w-0 flex-col items-center gap-0.5 rounded-xl bg-[var(--surface)] px-1.5 py-2.5 text-center text-[var(--text)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <div className="relative size-[74px] shrink-0">
                <svg aria-hidden="true" className="size-full" viewBox="0 0 74 74">
                  <circle
                    cx={37}
                    cy={37}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--line)"
                    strokeWidth={6}
                  />
                  {item.sets > 0 && (
                    <circle
                      cx={37}
                      cy={37}
                      r={RING_RADIUS}
                      fill="none"
                      stroke={statusStroke(item.status)}
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeDasharray={`${fill} ${RING_CIRCUMFERENCE}`}
                      transform="rotate(-90 37 37)"
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-base leading-tight font-bold text-[var(--text)] tabular-nums">
                    {doneText}
                  </span>
                  <span className="text-[10px] leading-tight text-[var(--muted)]">
                    {t('analysis.setsOfTarget', { target: item.target })}
                  </span>
                </div>
              </div>
              <span className="mt-1 w-full truncate text-sm font-semibold text-[var(--text)]">
                {name}
              </span>
              <span
                className="text-xs font-semibold"
                style={{ color: statusTextColor(item.status) }}
              >
                {statusLabel}
              </span>
              <span className="w-full truncate text-[11px] text-[var(--muted)]">
                {formatAgo(item)}
              </span>
            </button>
          );
        })}
      </div>

      {summary.unmappedSets > 0 && (
        <p className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-center text-xs text-[var(--muted)]">
          {t('analysis.unmappedSets', { n: summary.unmappedSets })}
        </p>
      )}

      {selectedItem && (
        <Dialog
          open
          onOpenChange={(open) => !open && setSelectedGroup(null)}
          title={t(`muscleGroup.${selectedItem.group}`)}
        >
          <div className="flex flex-col gap-3">
            <BodyDiagram selected={selectedItem.group} />
            <p className="text-sm leading-relaxed text-[var(--text)]">
              {t(`muscleGroupDesc.${selectedItem.group}`)}
            </p>
            <p className="text-xs text-[var(--muted)]">
              {t('analysis.commonExercises', { list: t(`muscleGroupEx.${selectedItem.group}`) })}
            </p>
            <p className="text-xs font-medium text-[var(--text2)]">
              {t('analysis.weeklyStatusLine', {
                done: formatSets(selectedItem.sets),
                target: selectedItem.target,
                status: t(`analysis.status.${selectedItem.status}`),
                ago: formatAgo(selectedItem),
              })}
            </p>
          </div>
        </Dialog>
      )}

      {editOpen && (
        <TargetEditorDialog
          open
          onOpenChange={setEditOpen}
          settingsTargets={settings.weeklyMuscleTargets}
          traineeTargets={trainee.weeklyMuscleTargets}
          onSaveTrainee={async (next) => {
            await repo.save('trainees', { ...trainee, weeklyMuscleTargets: next });
          }}
          onSaveDefault={async (next) => {
            await repo.updateSettings({ weeklyMuscleTargets: next });
          }}
        />
      )}
    </div>
  );
}
