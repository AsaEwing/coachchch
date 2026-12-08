// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { ExerciseId } from '../schema/common';

export const WizardGoal = z.enum(['hypertrophy', 'strength', 'general']);
export type WizardGoal = z.infer<typeof WizardGoal>;

export const WizardDays = z.union([
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);
export type WizardDays = z.infer<typeof WizardDays>;

export const WizardExperience = z.enum(['beginner', 'intermediate', 'advanced']);
export type WizardExperience = z.infer<typeof WizardExperience>;

export const WizardEquipment = z.enum(['gym', 'dumbbell', 'bodyweight']);
export type WizardEquipment = z.infer<typeof WizardEquipment>;

export const WizardDuration = z.union([z.literal(45), z.literal(60), z.literal(90)]);
export type WizardDuration = z.infer<typeof WizardDuration>;

export const SplitDayId = z.enum([
  'full-body-A',
  'full-body-B',
  'full-body-C',
  'upper-A',
  'upper-B',
  'lower-A',
  'lower-B',
  'push',
  'pull',
  'legs',
  'push-B',
  'pull-B',
  'legs-B',
  'chest-back',
  'shoulders-arms',
  'chest',
  'back',
  'shoulders',
  'arms',
  'torso',
  'limbs',
  'lower-glute',
]);
export type SplitDayId = z.infer<typeof SplitDayId>;

export const SplitId = z.enum([
  'full_body_2',
  'upper_lower_2',
  'full_body_3',
  'ppl_3',
  'upper_lower_full_3',
  'cb_sa_l_3',
  'upper_lower_4',
  'ppl_full_4',
  'torso_limbs_4',
  'ul_glute_4',
  'upper_lower_ppl_5',
  'upper_lower_full_5',
  'bro_5',
  'ppl_ab_6',
  'ppl_6',
  'cb_sa_l_6',
  'upper_lower_6',
]);
export type SplitId = z.infer<typeof SplitId>;

export const SlotPattern = z.enum([
  'squat',
  'hinge',
  'lunge',
  'horizontal_push',
  'horizontal_pull',
  'vertical_push',
  'vertical_pull',
  'isolation_push',
  'isolation_pull',
  'isolation_chest',
  'isolation_traps',
  'isolation_glute',
  'isolation_lower',
  'isolation_quad',
  'biceps',
  'triceps',
  'triceps_compound',
  'calves',
  'core',
]);
export type SlotPattern = z.infer<typeof SlotPattern>;

export const SlotRole = z.enum(['primary', 'compound', 'isolation']);
export type SlotRole = z.infer<typeof SlotRole>;

export const TemplateSlot = z.object({
  pattern: SlotPattern,
  role: SlotRole,
  candidates: z.object({
    gym: z.array(ExerciseId).min(1),
    dumbbell: z.array(ExerciseId),
    bodyweight: z.array(ExerciseId),
  }),
});
export type TemplateSlot = z.infer<typeof TemplateSlot>;

export const SplitTemplate = z.object({
  id: SplitDayId,
  status: z.enum(['draft', 'reviewed']),
  name: z.object({
    'zh-TW': z.string().min(1),
    en: z.string().min(1),
  }),
  slots: z.array(TemplateSlot).min(4),
});
export type SplitTemplate = z.infer<typeof SplitTemplate>;

export const WizardAnswers = z.object({
  goal: WizardGoal,
  daysPerWeek: WizardDays,
  experience: WizardExperience,
  equipment: WizardEquipment,
  minutesPerSession: WizardDuration.default(60),
});
export type WizardAnswers = z.infer<typeof WizardAnswers>;
