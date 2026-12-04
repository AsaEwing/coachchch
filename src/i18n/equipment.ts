// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { BUILTIN_PREFIX } from '../domain/schema/common';
import { dictionaries, DEFAULT_LOCALE, type MessageKey } from './dictionary';

/**
 * Display name of an equipment profile. Built-in profiles are translated;
 * the `name` stored in data is only a fallback. User profiles show their own name.
 */
export function equipmentProfileName(
  profile: { id: string; name: string },
  t: (key: MessageKey) => string,
): string {
  if (profile.id.startsWith(BUILTIN_PREFIX)) {
    const key = `equipment.builtin.${profile.id.slice(BUILTIN_PREFIX.length)}`;
    if (key in dictionaries[DEFAULT_LOCALE]) return t(key as MessageKey);
  }
  return profile.name;
}
