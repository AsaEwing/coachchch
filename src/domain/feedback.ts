// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import rawConfig from '../../config/feedback.json';
import type { Exercise, LoadType } from './schema/exercise';

const ALLOWED_HOSTS = new Set(['docs.google.com', 'forms.gle', 'github.com']);

function isAllowedFeedbackUrl(value: string): boolean {
  if (value === '') return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ALLOWED_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export const FeedbackBaseUrl = z
  .string()
  .refine(isAllowedFeedbackUrl, 'Feedback URL must be empty or an HTTPS Google Forms / GitHub URL');

export const ExerciseFeedbackEntries = z.object({
  nameZh: z.string(),
  nameEn: z.string(),
  primaryMuscles: z.string(),
  equipment: z.string(),
  mechanic: z.string(),
  loadType: z.string(),
  unilateral: z.string(),
  appVersion: z.string(),
  locale: z.string(),
});
export type ExerciseFeedbackEntries = z.infer<typeof ExerciseFeedbackEntries>;

export const GeneralFeedbackEntries = z.object({
  appVersion: z.string(),
  locale: z.string(),
  platform: z.string(),
  standalone: z.string(),
});
export type GeneralFeedbackEntries = z.infer<typeof GeneralFeedbackEntries>;

export const FeedbackConfig = z.object({
  exerciseRequest: z.object({
    baseUrl: FeedbackBaseUrl,
    entries: ExerciseFeedbackEntries,
  }),
  generalFeedback: z.object({
    baseUrl: FeedbackBaseUrl,
    entries: GeneralFeedbackEntries,
  }),
});
export type FeedbackConfig = z.infer<typeof FeedbackConfig>;

export const FEEDBACK_CONFIG: FeedbackConfig = FeedbackConfig.parse(rawConfig);

export interface ExerciseFeedbackPayload {
  nameZh?: string | null;
  nameEn?: string | null;
  primaryMuscles?: readonly string[];
  equipment?: readonly string[];
  mechanic?: Exercise['mechanic'];
  loadType?: LoadType;
  unilateral?: boolean;
  appVersion: string;
  locale: string;
}

export interface GeneralFeedbackPayload {
  appVersion: string;
  locale: string;
  platform: string;
  standalone: boolean;
}

function appendParams(
  baseUrl: string,
  entries: Readonly<Record<string, string>>,
  values: Readonly<Record<string, string>>,
): string | null {
  if (baseUrl === '') return null;
  const url = new URL(baseUrl);
  for (const [field, entryKey] of Object.entries(entries)) {
    const val = values[field];
    if (entryKey && val) url.searchParams.set(entryKey, val);
  }
  return url.toString();
}

/**
 * Build the prefilled URL for requesting a new exercise (§9.1 ①).
 * Strictly whitelists only exercise metadata, app version and locale — never trainee or session data.
 */
export function buildExerciseFeedbackUrl(
  config: FeedbackConfig,
  payload: ExerciseFeedbackPayload,
): string | null {
  const { baseUrl, entries } = config.exerciseRequest;
  const values: Record<keyof ExerciseFeedbackEntries, string> = {
    nameZh: payload.nameZh?.trim() ?? '',
    nameEn: payload.nameEn?.trim() ?? '',
    primaryMuscles: payload.primaryMuscles?.join(', ') ?? '',
    equipment: payload.equipment?.join(', ') ?? '',
    mechanic: payload.mechanic ?? '',
    loadType: payload.loadType ?? '',
    unilateral: payload.unilateral === undefined ? '' : payload.unilateral ? 'yes' : 'no',
    appVersion: payload.appVersion,
    locale: payload.locale,
  };
  return appendParams(baseUrl, entries, values);
}

/**
 * Build the prefilled URL for feature requests and bug reports (§9.1 ②).
 * Strictly whitelists only app version, locale, simplified platform and standalone mode.
 */
export function buildGeneralFeedbackUrl(
  config: FeedbackConfig,
  payload: GeneralFeedbackPayload,
): string | null {
  const { baseUrl, entries } = config.generalFeedback;
  const values: Record<keyof GeneralFeedbackEntries, string> = {
    appVersion: payload.appVersion,
    locale: payload.locale,
    platform: payload.platform,
    standalone: payload.standalone ? 'yes' : 'no',
  };
  return appendParams(baseUrl, entries, values);
}

export function exerciseToFeedbackPayload(
  exercise: {
    name: Exercise['name'];
    primaryMuscles: readonly string[];
    equipment: readonly string[];
    mechanic: Exercise['mechanic'];
    loadType: LoadType;
    unilateral: boolean;
  },
  meta: { appVersion: string; locale: string },
): ExerciseFeedbackPayload {
  return {
    nameZh: exercise.name['zh-TW'] ?? null,
    nameEn: exercise.name.en ?? null,
    primaryMuscles: exercise.primaryMuscles,
    equipment: exercise.equipment,
    mechanic: exercise.mechanic,
    loadType: exercise.loadType,
    unilateral: exercise.unilateral,
    appVersion: meta.appVersion,
    locale: meta.locale,
  };
}
