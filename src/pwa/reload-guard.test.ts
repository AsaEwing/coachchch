// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  canAutoReloadNow,
  hasActiveEditContext,
  isSafeAutoReloadPath,
  isSessionPath,
} from './reload-guard';

describe('isSessionPath', () => {
  it('matches active session routes only', () => {
    expect(isSessionPath('/sessions/01900000-0000-7000-8000-000000000001')).toBe(true);
    expect(isSessionPath('/sessions/abc/extra')).toBe(true);
    expect(isSessionPath('/sessions')).toBe(false);
    expect(isSessionPath('/trainees/123')).toBe(false);
  });
});

describe('isSafeAutoReloadPath', () => {
  it('allows read-only / non-editor views', () => {
    for (const p of [
      '/',
      '/templates',
      '/templates/',
      '/tools/1rm',
      '/exercises',
      '/settings',
      '/trainees/01a245bb-c42a-7000-8681-db70c6d99480',
      '/trainees/01a245bb-c42a-7000-8681-db70c6d99480/analysis',
      '/trainees/01a245bb-c42a-7000-8681-db70c6d99480/progress',
      '/trainees/01a245bb-c42a-7000-8681-db70c6d99480/progress/bb_back_squat',
    ]) {
      expect(isSafeAutoReloadPath(p), p).toBe(true);
    }
  });

  it('blocks sessions, program editor, trainee forms, wizards, and print views', () => {
    for (const p of [
      '/sessions/01a245bb-c42a-7000-8681-db70c6d99480',
      '/programs/01a245bb-c42a-7000-8681-db70c6d99480',
      '/programs/01a245bb-c42a-7000-8681-db70c6d99480/print/program',
      '/trainees/new',
      '/trainees/01a245bb-c42a-7000-8681-db70c6d99480/edit',
      '/trainees/01a245bb-c42a-7000-8681-db70c6d99480/programs/wizard',
      '/templates/wizard',
    ]) {
      expect(isSafeAutoReloadPath(p), p).toBe(false);
    }
  });
});

describe('hasActiveEditContext & canAutoReloadNow', () => {
  it('returns false when no dialog is open and body is focused', () => {
    document.body.innerHTML = '<div><button>OK</button></div>';
    expect(hasActiveEditContext(document)).toBe(false);
    expect(canAutoReloadNow('/settings', document)).toBe(true);
    expect(canAutoReloadNow('/sessions/abc', document)).toBe(false);
  });

  it('returns true when an input, textarea, select, contentEditable, or dialog is active', () => {
    document.body.innerHTML = '<input id="i" /><div role="dialog">Modal</div>';
    expect(hasActiveEditContext(document)).toBe(true);
    expect(canAutoReloadNow('/settings', document)).toBe(false);

    document.body.innerHTML = '<input id="i" />';
    const input = document.getElementById('i') as HTMLInputElement;
    input.focus();
    expect(hasActiveEditContext(document)).toBe(true);

    document.body.innerHTML = '<div id="ed" contenteditable="true" tabindex="0"></div>';
    const ed = document.getElementById('ed') as HTMLElement;
    Object.defineProperty(ed, 'isContentEditable', { value: true, configurable: true });
    ed.focus();
    expect(hasActiveEditContext(document)).toBe(true);
    document.body.innerHTML = '';
  });
});
