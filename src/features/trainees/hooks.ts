// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { nextDay, positionLabel } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import type { Session } from '../../domain/schema/session';
import { useRepo } from '../app/repo';

/** A trainee's programs, most recently edited first (templates excluded). */
export function programsOf(programs: readonly Program[], traineeId: string): Program[] {
  return programs
    .filter((p) => !p.isTemplate && p.traineeId === traineeId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** `W3D2` for the next day of a program, or null when every day is done. */
export function progressLabel(program: Program, sessions: readonly Session[]): string | null {
  const next = nextDay(program, sessions);
  return next ? positionLabel(next) : null;
}

export function useAllPrograms(): Program[] | undefined {
  const repo = useRepo();
  return useLiveQuery(() => repo.list('programs'), [repo]);
}

export function useAllSessions(): Session[] | undefined {
  const repo = useRepo();
  return useLiveQuery(() => repo.list('sessions'), [repo]);
}
