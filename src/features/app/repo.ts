// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext } from 'react';
import { BUILTIN_EQUIPMENT_PROFILES } from '../../domain/equipment';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import { Settings } from '../../domain/schema/settings';
import type { Trainee } from '../../domain/schema/trainee';
import { resolveSoloTrainee } from '../../domain/solo-today';
import { isClosedDbError, isVersionError, type Repository } from '../../storage';

export const RepoContext = createContext<Repository | null>(null);

export function useRepo(): Repository {
  const repo = useContext(RepoContext);
  if (!repo) throw new Error('useRepo must be used inside <RepoProvider>');
  return repo;
}

/**
 * Stored settings: undefined while loading, null before onboarding (no mode
 * chosen yet), otherwise the validated settings.
 */
export function useStoredSettings(): Settings | null | undefined {
  const repo = useRepo();
  return useLiveQuery(async () => {
    try {
      const row = await repo.db.kv.get('settings');
      const parsed = Settings.safeParse(row?.value);
      return parsed.success && parsed.data.mode ? parsed.data : null;
    } catch (err) {
      if (isVersionError(err) || isClosedDbError(err)) return null;
      throw err;
    }
  }, [repo]);
}

/** Active "self" trainee for solo mode: undefined while loading, null when none exists. */
export function useSoloTrainee(): Trainee | null | undefined {
  const repo = useRepo();
  return useLiveQuery(async () => {
    const [all, preferredId] = await Promise.all([repo.list('trainees'), repo.getSoloTraineeId()]);
    return resolveSoloTrainee(all, preferredId);
  }, [repo]);
}

/** Built-in profiles followed by the user's own (not deleted). */
export function useEquipmentProfiles(): EquipmentProfile[] {
  const repo = useRepo();
  const own = useLiveQuery(() => repo.list('equipmentProfiles'), [repo]) ?? [];
  return [...BUILTIN_EQUIPMENT_PROFILES, ...own];
}
