// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { backupReminder, type BackupState } from './backup';

const clean: BackupState = {
  lastExportAt: null,
  changedCount: 0,
  dirtySince: null,
  snoozedUntil: null,
  firstPromptShown: false,
};
const now = new Date('2026-12-10T12:00:00Z');
const ctx = { reminderDays: 7, completedSessions: 0, now };

describe('backupReminder', () => {
  it('is quiet with nothing to back up', () => {
    expect(backupReminder(clean, ctx)).toEqual({ kind: 'none' });
  });

  it('prompts the first backup once 3 sessions are completed, only once', () => {
    expect(backupReminder(clean, { ...ctx, completedSessions: 2 })).toEqual({ kind: 'none' });
    expect(backupReminder(clean, { ...ctx, completedSessions: 3 })).toEqual({ kind: 'first' });
    expect(
      backupReminder({ ...clean, firstPromptShown: true }, { ...ctx, completedSessions: 3 }),
    ).toEqual({ kind: 'none' });
    expect(
      backupReminder(
        { ...clean, lastExportAt: '2026-12-09T00:00:00Z' },
        { ...ctx, completedSessions: 3 },
      ),
    ).toEqual({ kind: 'none' });
  });

  it('the first prompt still appears when reminders are off', () => {
    expect(backupReminder(clean, { ...ctx, reminderDays: null, completedSessions: 3 })).toEqual({
      kind: 'first',
    });
  });

  it('is overdue after N days with unexported changes', () => {
    const state = {
      ...clean,
      firstPromptShown: true,
      lastExportAt: '2026-12-01T00:00:00Z',
      changedCount: 12,
    };
    expect(backupReminder(state, ctx)).toEqual({ kind: 'overdue', days: 9, changes: 12 });
    expect(backupReminder(state, { ...ctx, reminderDays: 10 })).toEqual({ kind: 'none' });
    expect(backupReminder({ ...state, changedCount: 0 }, ctx)).toEqual({ kind: 'none' });
  });

  it('counts from the first change when never exported', () => {
    const state = { ...clean, changedCount: 2, dirtySince: '2026-12-01T12:00:00Z' };
    expect(backupReminder(state, ctx)).toEqual({ kind: 'overdue', days: 9, changes: 2 });
    expect(backupReminder({ ...state, dirtySince: null }, ctx)).toEqual({ kind: 'none' });
  });

  it('respects snooze and the off switch', () => {
    const state = { ...clean, lastExportAt: '2026-11-01T00:00:00Z', changedCount: 1 };
    expect(backupReminder({ ...state, snoozedUntil: '2026-12-11T00:00:00Z' }, ctx)).toEqual({
      kind: 'none',
    });
    expect(backupReminder({ ...state, snoozedUntil: '2026-12-10T00:00:00Z' }, ctx).kind).toBe(
      'overdue',
    );
    expect(backupReminder(state, { ...ctx, reminderDays: null })).toEqual({ kind: 'none' });
  });
});
