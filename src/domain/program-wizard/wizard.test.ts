// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { Program } from '../schema/program';
import {
  buildProgramFromWizard,
  buildWizardPreview,
  canUsePct1RM,
  materializeSets,
  NEW_SPLIT_IDS,
  overrideKey,
  pickCandidate,
  prescribeSlot,
  recommendSplits,
  slotCountForDuration,
  SPLIT_TEMPLATES,
  WizardAnswers,
  type WizardDays,
  type WizardEquipment,
  type WizardExperience,
} from './index';

describe('recommendSplits', () => {
  const experiences: WizardExperience[] = ['beginner', 'intermediate', 'advanced'];

  it('covers every daysPerWeek x experience combination with recommended first and unique options', () => {
    const daysList: WizardDays[] = [2, 3, 4, 5, 6];
    for (const days of daysList) {
      for (const exp of experiences) {
        const res = recommendSplits(days, exp);
        expect(res.recommended.days).toHaveLength(days);
        expect(res.options[0]).toEqual(res.recommended);
        expect(res.options.length).toBeGreaterThanOrEqual(2);
        const ids = res.options.map((o) => o.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const opt of res.options) {
          expect(opt.days).toHaveLength(days);
        }
      }
    }
  });

  it('lists all applicable splits per day count in exact order', () => {
    expect(recommendSplits(2, 'beginner').options.map((o) => o.id)).toEqual([
      'full_body_2',
      'upper_lower_2',
    ]);
    expect(recommendSplits(2, 'advanced').recommended.id).toBe('full_body_2');

    expect(recommendSplits(3, 'beginner').options.map((o) => o.id)).toEqual([
      'full_body_3',
      'upper_lower_full_3',
      'ppl_3',
      'cb_sa_l_3',
    ]);
    expect(recommendSplits(3, 'beginner').recommended.id).toBe('full_body_3');
    expect(recommendSplits(3, 'intermediate').options.map((o) => o.id)).toEqual([
      'ppl_3',
      'upper_lower_full_3',
      'full_body_3',
      'cb_sa_l_3',
    ]);
    expect(recommendSplits(3, 'advanced').options.map((o) => o.id)).toEqual([
      'ppl_3',
      'upper_lower_full_3',
      'full_body_3',
      'cb_sa_l_3',
    ]);

    expect(recommendSplits(4, 'beginner').options.map((o) => o.id)).toEqual([
      'upper_lower_4',
      'ppl_full_4',
      'torso_limbs_4',
      'ul_glute_4',
    ]);
    expect(recommendSplits(5, 'intermediate').options.map((o) => o.id)).toEqual([
      'upper_lower_ppl_5',
      'upper_lower_full_5',
      'bro_5',
    ]);
    expect(recommendSplits(6, 'advanced').recommended.id).toBe('ppl_ab_6');
    expect(recommendSplits(6, 'advanced').options.map((o) => o.id)).toEqual([
      'ppl_ab_6',
      'ppl_6',
      'cb_sa_l_6',
      'upper_lower_6',
    ]);
    expect([...NEW_SPLIT_IDS].sort()).toEqual([
      'bro_5',
      'cb_sa_l_3',
      'cb_sa_l_6',
      'ppl_ab_6',
      'torso_limbs_4',
      'ul_glute_4',
    ]);
  });
});

describe('prescribeSlot and slotCountForDuration', () => {
  it('maps session duration to exercise count and caps at template size', () => {
    expect(slotCountForDuration(45, 7)).toBe(4);
    expect(slotCountForDuration(60, 7)).toBe(6);
    expect(slotCountForDuration(90, 8)).toBe(8);
    expect(slotCountForDuration(90, 7)).toBe(7);
  });

  it('only allows %1RM for intermediate/advanced strength goals', () => {
    expect(canUsePct1RM('strength', 'beginner')).toBe(false);
    expect(canUsePct1RM('strength', 'intermediate')).toBe(true);
    expect(canUsePct1RM('strength', 'advanced')).toBe(true);
    expect(canUsePct1RM('hypertrophy', 'advanced')).toBe(false);
    expect(canUsePct1RM('general', 'intermediate')).toBe(false);
  });

  it('prescribes hypertrophy compound and isolation sets correctly', () => {
    const primaryBeg = prescribeSlot({
      goal: 'hypertrophy',
      experience: 'beginner',
      role: 'primary',
      isFirstCompound: true,
    });
    expect(primaryBeg).toEqual({
      warmupSets: 1,
      workingSets: 3,
      reps: { min: 6, max: 10 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 2,
      restSec: 120,
    });

    const compoundInt = prescribeSlot({
      goal: 'hypertrophy',
      experience: 'intermediate',
      role: 'compound',
      isFirstCompound: false,
    });
    expect(compoundInt).toEqual({
      warmupSets: 0,
      workingSets: 4,
      reps: { min: 6, max: 10 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 2,
      restSec: 90,
    });

    const iso = prescribeSlot({
      goal: 'hypertrophy',
      experience: 'advanced',
      role: 'isolation',
      isFirstCompound: false,
    });
    expect(iso).toEqual({
      warmupSets: 0,
      workingSets: 3,
      reps: { min: 10, max: 15 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 2,
      restSec: 60,
    });
  });

  it('prescribes strength main lift (with optional %1RM for intermediate+) and accessories', () => {
    const mainBeg = prescribeSlot({
      goal: 'strength',
      experience: 'beginner',
      role: 'primary',
      isFirstCompound: true,
      usePct1RM: true, // ignored for beginners
    });
    expect(mainBeg).toEqual({
      warmupSets: 2,
      workingSets: 5,
      reps: { min: 3, max: 5 },
      durationSec: null,
      pct1RM: null,
      rpe: 8,
      rir: null,
      restSec: 180,
    });

    const mainIntPct = prescribeSlot({
      goal: 'strength',
      experience: 'intermediate',
      role: 'primary',
      isFirstCompound: true,
      usePct1RM: true,
    });
    expect(mainIntPct.pct1RM).toBe(80);
    expect(mainIntPct.rpe).toBe(8);
    expect(mainIntPct.warmupSets).toBe(2);

    const accCompound = prescribeSlot({
      goal: 'strength',
      experience: 'intermediate',
      role: 'compound',
      isFirstCompound: false,
    });
    expect(accCompound).toMatchObject({
      warmupSets: 0,
      workingSets: 3,
      reps: { min: 6, max: 10 },
      rir: 2,
      restSec: 120,
    });

    const accIso = prescribeSlot({
      goal: 'strength',
      experience: 'advanced',
      role: 'isolation',
      isFirstCompound: false,
    });
    expect(accIso).toEqual({
      warmupSets: 0,
      workingSets: 3,
      reps: { min: 10, max: 15 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 2,
      restSec: 60,
    });
  });

  it('prescribes general fitness and time-based exercises correctly', () => {
    const genCompound = prescribeSlot({
      goal: 'general',
      experience: 'beginner',
      role: 'primary',
      isFirstCompound: true,
    });
    expect(genCompound).toEqual({
      warmupSets: 1,
      workingSets: 3,
      reps: { min: 8, max: 12 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 3,
      restSec: 90,
    });

    const genIso = prescribeSlot({
      goal: 'general',
      experience: 'intermediate',
      role: 'isolation',
      isFirstCompound: false,
    });
    expect(genIso).toEqual({
      warmupSets: 0,
      workingSets: 3,
      reps: { min: 10, max: 15 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 3,
      restSec: 60,
    });

    const timeBeg = prescribeSlot({
      goal: 'general',
      experience: 'beginner',
      role: 'isolation',
      isFirstCompound: false,
      isTimeExercise: true,
    });
    expect(timeBeg).toMatchObject({ reps: null, durationSec: 45, rir: 3, workingSets: 3 });

    const timeAdv = prescribeSlot({
      goal: 'hypertrophy',
      experience: 'advanced',
      role: 'isolation',
      isFirstCompound: false,
      isTimeExercise: true,
    });
    expect(timeAdv).toMatchObject({ reps: null, durationSec: 60, rir: 2, workingSets: 3 });
  });

  it('materializes warmup and working sets for both rep-based and time-based prescriptions', () => {
    const repSets = materializeSets(
      prescribeSlot({
        goal: 'strength',
        experience: 'intermediate',
        role: 'primary',
        isFirstCompound: true,
        usePct1RM: true,
      }),
    );
    expect(repSets).toHaveLength(7);
    expect(repSets.slice(0, 2).every((s) => s.type === 'warmup' && s.target.pct1RM === null)).toBe(
      true,
    );
    expect(repSets.slice(2).every((s) => s.type === 'working' && s.target.pct1RM === 80)).toBe(
      true,
    );
    expect(repSets.map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    const timeSets = materializeSets(
      prescribeSlot({
        goal: 'general',
        experience: 'beginner',
        role: 'primary',
        isFirstCompound: true,
        isTimeExercise: true,
      }),
    );
    expect(timeSets).toHaveLength(4);
    expect(timeSets[0]?.type).toBe('warmup');
    expect(timeSets[0]?.target.durationSec).toBe(45);
    expect(timeSets[1]?.target.reps).toBeNull();
    expect(timeSets[1]?.target.durationSec).toBe(45);
  });
});

describe('pickCandidate, buildWizardPreview and buildProgramFromWizard', () => {
  it('picks the first unused candidate and falls back to candidates[0] if all are used', () => {
    const slot = SPLIT_TEMPLATES['full-body-A'].slots[0]!;
    expect(pickCandidate(slot, 'dumbbell', new Set())).toBe('db_squat');
    expect(pickCandidate(slot, 'dumbbell', new Set(['db_squat']))).toBe('db_plie_squat');
    expect(
      pickCandidate(slot, 'dumbbell', new Set(['db_squat', 'db_plie_squat', 'db_split_squat'])),
    ).toBe('db_squat');
  });

  it('skips slots with empty candidate lists for bodyweight and preserves beginner-safe defaults', () => {
    const answers = WizardAnswers.parse({
      goal: 'hypertrophy',
      daysPerWeek: 4,
      experience: 'beginner',
      equipment: 'bodyweight',
      minutesPerSession: 90,
    });
    const split = recommendSplits(4, 'beginner').recommended;
    const preview = buildWizardPreview({ answers, split, locale: 'zh-TW' });
    // Upper A/B skip the 4 single-joint isolation slots for bodyweight -> 4 compound slots
    expect(preview[0]?.slots).toHaveLength(4);
    expect(preview[0]?.slots[0]?.exerciseId).toBe('bw_incline_push_up');
    // Lower B starts with glute bridge (never nordic curl first)
    expect(preview[3]?.slots[0]?.exerciseId).toBe('bw_glute_bridge');
  });

  it('builds a preview with overrides, time detection, and numbered duplicate days (e.g. 6-day PPL)', () => {
    const answers = WizardAnswers.parse({
      goal: 'hypertrophy',
      daysPerWeek: 6,
      experience: 'intermediate',
      equipment: 'gym',
      minutesPerSession: 90,
    });
    const split = recommendSplits(6, 'intermediate').options.find((o) => o.id === 'ppl_6')!;
    const preview = buildWizardPreview({
      answers,
      split,
      locale: 'en',
      isTimeExercise: (id) => id === 'bw_plank',
      overrides: {
        [overrideKey(0, 0)]: 'machine_chest_press',
        [overrideKey(0, 1)]: 'not_a_valid_candidate',
      },
    });
    expect(preview).toHaveLength(6);
    expect(preview[0]?.dayName).toBe('Push 1');
    expect(preview[3]?.dayName).toBe('Push 2');
    expect(preview[0]?.slots[0]?.exerciseId).toBe('machine_chest_press');
    expect(preview[0]?.slots[1]?.exerciseId).toBe('bb_overhead_press');
    expect(preview[0]?.slots[0]?.prescription.warmupSets).toBe(1);
    expect(preview[0]?.slots[1]?.prescription.warmupSets).toBe(0);
  });

  it('builds 6-day recommended ppl_ab_6 with distinct A/B exercises and builds non-empty schedules for all splits across gym/dumbbell/bodyweight', () => {
    const abSplit = recommendSplits(6, 'intermediate').recommended;
    expect(abSplit.id).toBe('ppl_ab_6');
    const abPreview = buildWizardPreview({
      answers: WizardAnswers.parse({
        goal: 'hypertrophy',
        daysPerWeek: 6,
        experience: 'intermediate',
        equipment: 'gym',
        minutesPerSession: 60,
      }),
      split: abSplit,
      locale: 'zh-TW',
    });
    expect(abPreview).toHaveLength(6);
    const day1Ids = abPreview[0]!.slots.map((s) => s.exerciseId);
    const day4Ids = abPreview[3]!.slots.map((s) => s.exerciseId);
    expect(day4Ids).not.toEqual(day1Ids);
    expect(abPreview[3]!.slots[0]!.exerciseId).toBe('bb_overhead_press');
    expect(abPreview[4]!.slots[0]!.exerciseId).toBe('bb_deadlift');
    expect(abPreview[5]!.slots[0]!.exerciseId).toBe('bb_front_squat');

    const equipments: WizardEquipment[] = ['gym', 'dumbbell', 'bodyweight'];
    for (const days of [2, 3, 4, 5, 6] as const) {
      for (const opt of recommendSplits(days, 'intermediate').options) {
        for (const equipment of equipments) {
          const preview = buildWizardPreview({
            answers: WizardAnswers.parse({
              goal: 'hypertrophy',
              daysPerWeek: days,
              experience: 'intermediate',
              equipment,
              minutesPerSession: 60,
            }),
            split: opt,
            locale: 'zh-TW',
          });
          expect(preview).toHaveLength(days);
          for (const d of preview) {
            expect(
              d.slots.length,
              `${opt.id} day ${d.dayIndex + 1} (${d.templateId}) under ${equipment} empty`,
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('defaults optional preview args and materializes a valid Program schema draft', () => {
    const answers = WizardAnswers.parse({
      goal: 'general',
      daysPerWeek: 3,
      experience: 'beginner',
      equipment: 'dumbbell',
    });
    expect(answers.minutesPerSession).toBe(60);

    const split = recommendSplits(3, 'beginner').recommended;
    const preview = buildWizardPreview({ answers, split, locale: 'zh-TW' });
    expect(preview).toHaveLength(3);
    expect(preview[0]?.dayName).toBe('全身 A');
    expect(preview[0]?.slots).toHaveLength(6);

    const traineeDraft = buildProgramFromWizard({
      name: '新手全身課表',
      weeks: 8,
      startDate: '2026-12-07',
      traineeId: '01950000-0000-7000-8000-000000000001',
      preview,
    });
    const parsed = Program.parse({
      ...traineeDraft,
      createdAt: '2026-12-04T12:00:00.000Z',
      updatedAt: '2026-12-04T12:00:00.000Z',
    });
    expect(parsed.weeks).toHaveLength(8);
    expect(parsed.weeks[0]?.days).toHaveLength(3);
    expect(parsed.weeks[7]?.index).toBe(8);
    expect(parsed.weeks[0]?.id).not.toBe(parsed.weeks[1]?.id);
    expect(parsed.startDate).toBe('2026-12-07');
    expect(parsed.isTemplate).toBe(false);

    const noStartDate = buildProgramFromWizard({
      name: '無開始日課表',
      weeks: 1,
      traineeId: '01950000-0000-7000-8000-000000000001',
      preview,
    });
    expect(noStartDate.startDate).toBeNull();
    expect(noStartDate.weeks).toHaveLength(1);

    const templateDraft = buildProgramFromWizard({
      name: '精靈範本',
      weeks: 4,
      startDate: '2026-12-07',
      traineeId: null,
      preview,
    });
    expect(templateDraft.isTemplate).toBe(true);
    expect(templateDraft.startDate).toBeNull();
  });
});
