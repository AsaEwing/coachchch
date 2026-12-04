// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  getBackupState,
  markChanged,
  markExported,
  markFirstPromptShown,
  snoozeBackupReminder,
} from './backup-state';
import { setup } from './test-helpers';

describe('backup state', () => {
  it('starts empty', async () => {
    const { db } = setup();
    expect(await getBackupState(db)).toEqual({
      lastExportAt: null,
      changedCount: 0,
      dirtySince: null,
      snoozedUntil: null,
      firstPromptShown: false,
    });
  });

  it('tracks changes until exported', async () => {
    const { db } = setup();
    const now = new Date('2026-12-01T00:00:00Z');
    await markChanged(db, [], now);
    expect((await getBackupState(db)).dirtySince).toBeNull();
    await markChanged(db, ['trainees:a', 'trainees:a', 'sessions:b'], now);
    await markChanged(db, ['sessions:b'], new Date('2026-12-02T00:00:00Z'));
    expect(await getBackupState(db)).toMatchObject({
      changedCount: 2,
      dirtySince: '2026-12-01T00:00:00.000Z',
    });
    await markExported(db, '2026-12-03T00:00:00.000Z');
    expect(await getBackupState(db)).toMatchObject({
      changedCount: 0,
      dirtySince: null,
      lastExportAt: '2026-12-03T00:00:00.000Z',
    });
    await markExported(db, new Date('2026-12-04T00:00:00Z'));
    expect((await getBackupState(db)).lastExportAt).toBe('2026-12-04T00:00:00.000Z');
  });

  it('snoozes for 24 hours and remembers the first prompt', async () => {
    const { db } = setup();
    await snoozeBackupReminder(db, new Date('2026-12-01T08:00:00Z'));
    await markFirstPromptShown(db);
    expect(await getBackupState(db)).toMatchObject({
      snoozedUntil: '2026-12-02T08:00:00.000Z',
      firstPromptShown: true,
    });
  });
});
