// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ParsedSet, ParsedWorkout } from '../../domain/text-import';
import { formatDate, type Locale, type MessageKey } from '../../i18n';

type Translator = (key: MessageKey, params?: Record<string, string | number>) => string;

/** Format a local Date as YYYY-MM-DD without UTC drift. */
export function todayLocalIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Format a compact set summary such as `5 組 · 28.5–40 kg × 8` matching Import.dc.html. */
export function formatSetSummary(sets: readonly ParsedSet[], t: Translator): string {
  const units = new Set(sets.map((s) => s.weight.unit));
  const weights = sets.map((s) => s.weight.value);
  const reps = sets.map((s) => s.reps);
  const wLo = Math.min(...weights);
  const wHi = Math.max(...weights);
  const rLo = Math.min(...reps);
  const rHi = Math.max(...reps);

  const load =
    units.size === 1
      ? wLo === wHi
        ? `${wLo} ${sets[0]!.weight.unit}`
        : `${wLo}–${wHi} ${sets[0]!.weight.unit}`
      : sets.map((s) => `${s.weight.value} ${s.weight.unit}`).join(', ');
  const repText = rLo === rHi ? String(rLo) : `${rLo}–${rHi}`;
  return t('textImport.setSummary', { count: sets.length, load, reps: repText });
}

export function formatDurationText(durationMin: number, t: Translator): string {
  const h = Math.floor(durationMin / 60);
  const m = durationMin % 60;
  if (h > 0 && m > 0) return t('textImport.meta.hoursMin', { h, m });
  if (h > 0) return t('textImport.meta.hoursOnly', { h });
  return t('textImport.meta.minsOnly', { m });
}

export function formatWorkoutWhen(
  parsed: Pick<ParsedWorkout, 'date' | 'startTime' | 'durationMin'>,
  resolvedDate: string,
  locale: Locale,
  t: Translator,
): string {
  const datePart = parsed.date
    ? formatDate(parsed.date, locale)
    : t('textImport.meta.missingDate', { date: formatDate(resolvedDate, locale) });
  const parts: string[] = [datePart];
  if (parsed.startTime) {
    parts.push(t('textImport.meta.start', { time: parsed.startTime }));
  }
  if (parsed.durationMin !== undefined) {
    parts.push(
      t('textImport.meta.duration', { duration: formatDurationText(parsed.durationMin, t) }),
    );
  }
  return parts.join(' · ');
}
