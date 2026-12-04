// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useCallback, useEffect, useRef, useState } from 'react';

export interface RestTimer {
  /** Whole seconds left, or null when no rest is running. */
  remaining: number | null;
  total: number;
  start: (seconds: number) => void;
  add: (seconds: number) => void;
  skip: () => void;
}

interface TimerState {
  endsAt: number | null;
  total: number;
  remainingMs: number | null;
}

const IDLE: TimerState = { endsAt: null, total: 0, remainingMs: null };
const storageKey = (sessionId: string) => `coachchch.rest.${sessionId}`;

/**
 * Rest countdown kept as an end timestamp, so it stays correct after the
 * screen sleeps, the tab is backgrounded or the page reloads (§5.4 LG-3).
 */
export function useRestTimer(
  sessionId: string,
  onDone: () => void,
  now: () => number = Date.now,
): RestTimer {
  const [state, setState] = useState<TimerState>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey(sessionId)) ?? 'null') as {
        endsAt: number;
        total: number;
      } | null;
      const left = saved ? saved.endsAt - now() : 0;
      if (saved && left > 0) return { ...saved, remainingMs: left };
    } catch {
      // Ignore unreadable state.
    }
    return IDLE;
  });
  const done = useRef(onDone);
  const clock = useRef(now);
  useEffect(() => {
    done.current = onDone;
    clock.current = now;
  });

  const persist = useCallback(
    (endsAt: number | null, total: number) => {
      if (endsAt === null) {
        sessionStorage.removeItem(storageKey(sessionId));
        setState(IDLE);
      } else {
        sessionStorage.setItem(storageKey(sessionId), JSON.stringify({ endsAt, total }));
        setState({ endsAt, total, remainingMs: endsAt - clock.current() });
      }
    },
    [sessionId],
  );

  const endsAt = state.endsAt;
  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const left = endsAt - clock.current();
      if (left <= 0) {
        persist(null, 0);
        done.current();
      } else {
        setState((s) => ({ ...s, remainingMs: left }));
      }
    }, 250);
    return () => clearInterval(id);
  }, [endsAt, persist]);

  return {
    remaining: state.remainingMs === null ? null : Math.ceil(state.remainingMs / 1000),
    total: state.total,
    start: (seconds) => persist(seconds > 0 ? now() + seconds * 1000 : null, seconds),
    add: (seconds) => {
      if (state.endsAt !== null) persist(state.endsAt + seconds * 1000, state.total + seconds);
    },
    skip: () => persist(null, 0),
  };
}
