// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import type { Session } from '../../domain/schema/session';
import type { Trainee } from '../../domain/schema/trainee';
import { useRepo } from '../app/repo';

/** A trainee and their sessions; undefined while loading, trainee null when missing. */
export function useTraineeData(
  traineeId: string,
): { trainee: Trainee | null; sessions: Session[] } | undefined {
  const repo = useRepo();
  return useLiveQuery(async () => {
    const trainee = (await repo.get('trainees', traineeId)) ?? null;
    const sessions = trainee ? await repo.sessionsOf(trainee.id) : [];
    return { trainee, sessions };
  }, [repo, traineeId]);
}
