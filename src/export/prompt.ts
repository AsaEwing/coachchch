// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// "Copy AI analysis prompt" (§8.2 b): instructions followed by the data.
import type { Translate } from './schedule';

export function aiPrompt(t: Translate, markdown: string): string {
  return `${t('export.prompt')}\n\n${markdown}`;
}
