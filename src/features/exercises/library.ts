// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { createContext, useContext } from 'react';
import type { SearchableExercise } from '../../domain/library';
import type { Exercise, LoadType } from '../../domain/schema/exercise';
import { LibraryExercise } from '../../domain/schema/library';

/** What the picker and editor need from both library and custom exercises. */
export interface PickerExercise extends SearchableExercise {
  mechanic: Exercise['mechanic'];
  loadType: LoadType;
  bodyweightFactor?: number;
  defaultEquipmentProfileId: string | null;
  unilateral: boolean;
  instructions?: LibraryExercise['instructions'];
  custom: boolean;
}

export type LibraryStatus = 'loading' | 'ready' | 'error';

export interface LibraryValue {
  status: LibraryStatus;
  /** Custom exercises first, then the built-in library. */
  exercises: PickerExercise[];
  byId: ReadonlyMap<string, PickerExercise>;
}

export const LibraryContext = createContext<LibraryValue>({
  status: 'loading',
  exercises: [],
  byId: new Map(),
});

export function useLibrary(): LibraryValue {
  return useContext(LibraryContext);
}

/** The built-in library, merged at build time into /library.json (precached for offline use). */
export async function fetchLibrary(): Promise<LibraryExercise[]> {
  const res = await fetch('/library.json');
  if (!res.ok) throw new Error(`library.json: ${res.status}`);
  const json = (await res.json()) as { exercises: unknown };
  return LibraryExercise.array().parse(json.exercises);
}

export function customToPicker(e: Exercise): PickerExercise {
  return {
    id: e.id,
    tier: 'default',
    name: e.name,
    primaryMuscles: e.primaryMuscles,
    secondaryMuscles: e.secondaryMuscles,
    equipment: e.equipment,
    mechanic: e.mechanic,
    loadType: e.loadType,
    defaultEquipmentProfileId: e.defaultEquipmentProfileId,
    unilateral: e.unilateral,
    custom: true,
  };
}
