// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Pure weekly muscle-group set volume calculation (M12). Derived on the fly, never stored.
import { addDays } from './dates';
import { weekStart } from './progress';
import { MUSCLE_GROUPS, type MuscleGroup, type WeeklyMuscleTargets } from './schema/muscle';
import type { LoggedSet, Session } from './schema/session';

export { MUSCLE_GROUPS, type MuscleGroup, type WeeklyMuscleTargets };

/** Default weekly working-set targets per muscle group (M12 A4). */
export const DEFAULT_WEEKLY_MUSCLE_TARGETS: Readonly<Record<MuscleGroup, number>> = {
  chest: 10,
  back: 10,
  shoulders: 10,
  quadriceps: 10,
  glutes: 6,
  hamstrings: 6,
  biceps: 6,
  triceps: 6,
  abdominals: 6,
  calves: 6,
  lower_back: 4,
  adductors: 4,
  abductors: 4,
  forearms: 4,
  traps: 4,
};

const RAW_TO_GROUP: Readonly<Record<string, MuscleGroup>> = {
  chest: 'chest',
  lats: 'back',
  'middle back': 'back',
  shoulders: 'shoulders',
  quadriceps: 'quadriceps',
  glutes: 'glutes',
  hamstrings: 'hamstrings',
  biceps: 'biceps',
  triceps: 'triceps',
  abdominals: 'abdominals',
  calves: 'calves',
  'lower back': 'lower_back',
  adductors: 'adductors',
  abductors: 'abductors',
  forearms: 'forearms',
  traps: 'traps',
  neck: 'traps',
};

/** Map a free-exercise-db muscle name to one of the 15 canonical groups, or null if unknown. */
export function mapRawMuscleToGroup(raw: string): MuscleGroup | null {
  return RAW_TO_GROUP[raw.trim().toLowerCase()] ?? null;
}

/**
 * Effective weekly targets per muscle group:
 * trainee override > settings default > built-in default (10 / 6 / 4).
 */
export function resolveWeeklyTargets(
  settingsTargets?: WeeklyMuscleTargets,
  traineeTargets?: WeeklyMuscleTargets,
): Record<MuscleGroup, number> {
  const result = { ...DEFAULT_WEEKLY_MUSCLE_TARGETS };
  for (const g of MUSCLE_GROUPS) {
    const val = traineeTargets?.[g] ?? settingsTargets?.[g];
    if (val !== undefined) result[g] = val;
  }
  return result;
}

/**
 * Compact a full target map into a sparse diff relative to a baseline map.
 * Returns undefined when every group matches the baseline.
 */
export function diffWeeklyTargets(
  targets: Readonly<Record<MuscleGroup, number>>,
  baseline: Readonly<Record<MuscleGroup, number>>,
): WeeklyMuscleTargets | undefined {
  const diff: WeeklyMuscleTargets = {};
  let any = false;
  for (const g of MUSCLE_GROUPS) {
    if (targets[g] !== baseline[g]) {
      diff[g] = targets[g];
      any = true;
    }
  }
  return any ? diff : undefined;
}

/** Local calendar week [Monday, Sunday] for `today` (YYYY-MM-DD), shifted by `weekOffset` weeks. */
export function calendarWeekRange(
  today: string,
  weekOffset: 0 | -1 = 0,
): { start: string; end: string } {
  const start = addDays(weekStart(today), weekOffset * 7);
  return { start, end: addDays(start, 6) };
}

export type MuscleVolumeStatus = 'untrained' | 'under' | 'met' | 'over';

const STATUS_RANK: Readonly<Record<MuscleVolumeStatus, number>> = {
  untrained: 0,
  under: 1,
  met: 2,
  over: 3,
};

/** Classify weekly sets against target: 0 = untrained, < target = under, < 1.5× = met, >= 1.5× = over. */
export function muscleStatus(sets: number, target: number): MuscleVolumeStatus {
  if (sets <= 0) return 'untrained';
  if (target <= 0) return 'over';
  if (sets < target) return 'under';
  if (sets >= target * 1.5) return 'over';
  return 'met';
}

export interface ExerciseMuscles {
  primary: readonly string[];
  secondary: readonly string[];
}

export interface MuscleVolumeItem {
  group: MuscleGroup;
  sets: number;
  target: number;
  status: MuscleVolumeStatus;
  /** Completion ratio (`sets / target`), or 0 when untrained / Infinity when target is 0 and trained. */
  ratio: number;
  /** Days since last trained within the 28-day window up to `today`; null if not trained in 4 weeks. */
  daysSinceLastTrained: number | null;
}

export interface WeeklyMuscleSummary {
  start: string;
  end: string;
  groups: MuscleVolumeItem[];
  /** Number of groups that reached target (status === 'met' || status === 'over'). */
  metCount: number;
  totalGroups: number;
  /** Completed working sets in the week whose exercise had no mapped muscles. */
  unmappedSets: number;
}

const sessionCounts = (s: Session) =>
  !s.deletedAt && s.status !== 'skipped' && s.status !== 'planned';

const isCompletedWorkingSet = (s: LoggedSet) => s.completed && s.type !== 'warmup';

/** Difference in whole calendar days: `b - a` for YYYY-MM-DD strings. */
function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Per-set credit map for an exercise: primary = 1, secondary = 0.5, max per group. */
export function exerciseMuscleCredits(
  muscles: ExerciseMuscles | undefined,
): Map<MuscleGroup, number> {
  const credits = new Map<MuscleGroup, number>();
  if (!muscles) return credits;
  for (const raw of muscles.primary) {
    const g = mapRawMuscleToGroup(raw);
    if (g) credits.set(g, 1);
  }
  for (const raw of muscles.secondary) {
    const g = mapRawMuscleToGroup(raw);
    if (g && !credits.has(g)) credits.set(g, 0.5);
  }
  return credits;
}

/**
 * Compute weekly muscle-group set volume for a trainee in a calendar week (Mon–Sun).
 * - Counts only completed working sets (warm-up excluded; time/distance included).
 * - Primary muscle = 1 set, secondary = 0.5 set, capped at max credit per group per set.
 * - Custom exercises with no mapped muscles are accumulated into `unmappedSets`.
 * - Sorted by: untrained → under → met → over, then ascending ratio, then canonical order.
 */
export function weeklyMuscleVolume(args: {
  sessions: readonly Session[];
  traineeId: string;
  today: string;
  weekOffset?: 0 | -1;
  targets?: Readonly<Record<MuscleGroup, number>>;
  musclesOf: (exerciseId: string) => ExerciseMuscles | undefined;
}): WeeklyMuscleSummary {
  const { sessions, traineeId, today, weekOffset = 0, musclesOf } = args;
  const targets = args.targets ?? DEFAULT_WEEKLY_MUSCLE_TARGETS;
  const { start, end } = calendarWeekRange(today, weekOffset);
  const recentStart = addDays(today, -27);

  const totals = new Map<MuscleGroup, number>(MUSCLE_GROUPS.map((g) => [g, 0]));
  const lastDate = new Map<MuscleGroup, string>();
  let unmappedSets = 0;

  for (const session of sessions) {
    if (!sessionCounts(session) || session.traineeId !== traineeId) continue;
    const inWeek = session.date >= start && session.date <= end;
    const inRecent = session.date >= recentStart && session.date <= today;
    if (!inWeek && !inRecent) continue;

    for (const entry of session.entries) {
      const workingCount = entry.sets.filter(isCompletedWorkingSet).length;
      if (workingCount === 0) continue;
      const credits = exerciseMuscleCredits(musclesOf(entry.exerciseId));
      if (credits.size === 0) {
        if (inWeek) unmappedSets += workingCount;
        continue;
      }
      for (const [group, credit] of credits) {
        if (inWeek) {
          totals.set(group, Math.round((totals.get(group)! + workingCount * credit) * 10) / 10);
        }
        if (inRecent) {
          const prev = lastDate.get(group);
          if (!prev || session.date > prev) lastDate.set(group, session.date);
        }
      }
    }
  }

  const orderIndex = new Map<MuscleGroup, number>(MUSCLE_GROUPS.map((g, i) => [g, i]));
  const groups: MuscleVolumeItem[] = MUSCLE_GROUPS.map((group) => {
    const sets = totals.get(group)!;
    const target = targets[group];
    const status = muscleStatus(sets, target);
    const ratio = sets <= 0 ? 0 : target <= 0 ? Infinity : sets / target;
    const last = lastDate.get(group);
    return {
      group,
      sets,
      target,
      status,
      ratio,
      daysSinceLastTrained: last ? diffDays(last, today) : null,
    };
  });

  groups.sort(
    (a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      a.ratio - b.ratio ||
      orderIndex.get(a.group)! - orderIndex.get(b.group)!,
  );

  const metCount = groups.filter((g) => g.status === 'met' || g.status === 'over').length;
  return {
    start,
    end,
    groups,
    metCount,
    totalGroups: MUSCLE_GROUPS.length,
    unmappedSets,
  };
}
