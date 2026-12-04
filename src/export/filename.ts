// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { safeSegment } from '../domain/filename';

/** coachchch_<part>_<part>….<ext>, e.g. coachchch_小明_2026-12-04.csv (same scheme as §6.2). */
export function exportFileName(parts: readonly string[], ext: string): string {
  return ['coachchch', ...parts.map(safeSegment)].filter(Boolean).join('_') + ext;
}
