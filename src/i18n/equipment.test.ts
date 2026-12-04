// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { BUILTIN_EQUIPMENT_PROFILES } from '../domain/equipment';
import { translate, type Locale, type MessageKey } from './dictionary';
import { equipmentProfileName } from './equipment';

const t = (locale: Locale) => (key: MessageKey) => translate(locale, key);

describe('equipmentProfileName', () => {
  it('translates every built-in profile in both locales', () => {
    for (const p of BUILTIN_EQUIPMENT_PROFILES) {
      const zh = equipmentProfileName(p, t('zh-TW'));
      const en = equipmentProfileName(p, t('en'));
      expect(zh).not.toMatch(/^equipment\./);
      expect(en).not.toMatch(/^equipment\./);
      expect(en).not.toBe(zh);
    }
  });

  it('uses the stored name for user profiles and unknown built-ins', () => {
    expect(
      equipmentProfileName(
        { id: '0190a000-0000-7000-8000-000000000000', name: 'A 健身房啞鈴' },
        t('en'),
      ),
    ).toBe('A 健身房啞鈴');
    expect(equipmentProfileName({ id: 'builtin:future_thing', name: 'Future' }, t('zh-TW'))).toBe(
      'Future',
    );
  });
});
