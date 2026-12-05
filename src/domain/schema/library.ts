// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { SNAKE_ID_RE } from '../ids';
import { EquipmentProfileId } from './common';
import { LoadType } from './exercise';

/** Muscle vocabulary from free-exercise-db; display names live in i18n. */
export const Muscle = z.enum([
  'abdominals',
  'abductors',
  'adductors',
  'biceps',
  'calves',
  'chest',
  'forearms',
  'glutes',
  'hamstrings',
  'lats',
  'lower back',
  'middle back',
  'neck',
  'quadriceps',
  'shoulders',
  'traps',
  'triceps',
]);
export type Muscle = z.infer<typeof Muscle>;

export const Equipment = z.enum([
  'medicine ball',
  'dumbbell',
  'body only',
  'bands',
  'kettlebells',
  'foam roll',
  'cable',
  'machine',
  'barbell',
  'exercise ball',
  'e-z curl bar',
  'other',
]);
export type Equipment = z.infer<typeof Equipment>;

export const ExerciseCategory = z.enum([
  'powerlifting',
  'strength',
  'stretching',
  'cardio',
  'olympic weightlifting',
  'strongman',
  'plyometrics',
]);
export type ExerciseCategory = z.infer<typeof ExerciseCategory>;

export const LibraryTier = z.enum(['default', 'more']);
export type LibraryTier = z.infer<typeof LibraryTier>;

/** A built-in exercise: one file per exercise in data/exercises (CC0). */
export const LibraryExercise = z
  .object({
    id: z.string().regex(SNAKE_ID_RE, 'Expected a snake_case id'),
    tier: LibraryTier,
    name: z.object({ 'zh-TW': z.string().min(1).optional(), en: z.string().min(1) }),
    primaryMuscles: z.array(Muscle),
    secondaryMuscles: z.array(Muscle),
    equipment: z.array(Equipment),
    mechanic: z.enum(['compound', 'isolation']).nullable(),
    force: z.enum(['push', 'pull', 'static']).nullable(),
    level: z.enum(['beginner', 'intermediate', 'expert']),
    category: ExerciseCategory,
    loadType: LoadType,
    bodyweightFactor: z.number().min(0).max(1.2).optional(),
    defaultEquipmentProfileId: EquipmentProfileId.nullable(),
    unilateral: z.boolean(),
    instructions: z.object({ en: z.array(z.string()) }),
    source: z.object({
      name: z.literal('free-exercise-db'),
      id: z.string().min(1),
      commit: z.string().regex(/^[0-9a-f]{40}$/),
    }),
  })
  .refine((e) => e.tier !== 'default' || e.name['zh-TW'] !== undefined, {
    message: 'Default exercises need a zh-TW name',
    path: ['name', 'zh-TW'],
  });
export type LibraryExercise = z.infer<typeof LibraryExercise>;
