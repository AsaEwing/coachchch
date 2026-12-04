// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Component test helpers. Fictional data only.
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { uuidv7 } from './domain/ids';
import type { LibraryExercise } from './domain/schema/library';
import { DEFAULT_SETTINGS, type Settings } from './domain/schema/settings';
import { RepoProvider } from './features/app/RepoProvider';
import { LibraryProvider } from './features/exercises/LibraryProvider';
import { I18nProvider } from './i18n';
import { CoachchchDB, Repository } from './storage';

const SHA = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5';

export function libraryExercise(
  id: string,
  zh: string | undefined,
  en: string,
  over: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    tier: zh ? 'default' : 'more',
    name: zh ? { 'zh-TW': zh, en } : { en },
    primaryMuscles: ['quadriceps'],
    secondaryMuscles: [],
    equipment: ['barbell'],
    mechanic: 'compound',
    force: 'push',
    level: 'beginner',
    category: 'strength',
    loadType: 'load',
    defaultEquipmentProfileId: 'builtin:kg_barbell',
    unilateral: false,
    instructions: { en: [] },
    source: { name: 'free-exercise-db', id, commit: SHA },
    ...over,
  };
}

export const TEST_LIBRARY: LibraryExercise[] = [
  libraryExercise('bb_back_squat', '槓鈴背蹲舉', 'Barbell Squat'),
  libraryExercise('bb_bench_press', '槓鈴臥推', 'Barbell Bench Press - Medium Grip', {
    primaryMuscles: ['chest'],
  }),
  libraryExercise('db_bench_press', '啞鈴臥推', 'Dumbbell Bench Press', {
    primaryMuscles: ['chest'],
    equipment: ['dumbbell'],
    defaultEquipmentProfileId: 'builtin:kg_dumbbell',
  }),
  libraryExercise('bw_plank', '棒式', 'Plank', {
    equipment: ['body only'],
    loadType: 'time',
    defaultEquipmentProfileId: null,
  }),
  libraryExercise('zercher_squats', undefined, 'Zercher Squats'),
];

export function newRepo(): Repository {
  return new Repository(new CoachchchDB(`test-${uuidv7()}`));
}

export async function withSettings(repo: Repository, over: Partial<Settings> = {}) {
  await repo.saveSettings({ ...DEFAULT_SETTINGS, mode: 'coach', ownerName: '測試教練', ...over });
}

/** Render with repository, zh-TW strings, a stub library and an in-memory router. */
export function renderWithApp(
  ui: ReactNode,
  { repo = newRepo(), path = '/' }: { repo?: Repository; path?: string } = {},
) {
  const location = memoryLocation({ path, record: true });
  const load = () => Promise.resolve(TEST_LIBRARY);
  const result = render(
    <RepoProvider repo={repo}>
      <I18nProvider locale="zh-TW">
        <LibraryProvider load={load}>
          <Router hook={location.hook}>{ui}</Router>
        </LibraryProvider>
      </I18nProvider>
    </RepoProvider>,
  );
  return { ...result, repo, location };
}
