// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none';

/** Parse a numeric text field: empty → null, invalid → undefined. Accepts a decimal comma. */
export function parseNumber(text: string): number | null | undefined {
  const trimmed = text.normalize('NFKC').trim().replace(',', '.');
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}
