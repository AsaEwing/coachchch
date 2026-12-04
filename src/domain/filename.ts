// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// File-name helpers shared by project files (§6.2) and exports (§8).
/** Characters not allowed in file names on Windows/macOS, plus control characters. */
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]+/g;

/** One part of a file name: unsafe characters removed, spaces turned into hyphens. */
export function safeSegment(text: string): string {
  return text.normalize('NFC').replace(UNSAFE_FILENAME_CHARS, '').trim().replace(/\s+/g, '-');
}
