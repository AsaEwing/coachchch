// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Switch } from 'wouter';
import { uuidv7 } from '../../domain/ids';
import { CUSTOM_PREFIX } from '../../domain/schema/common';
import type { LibraryExercise } from '../../domain/schema/library';
import { makeImportAlias, makeSession, makeTrainee } from '../../domain/test-fixtures';
import { normalizeExerciseName } from '../../domain/text-import/match';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';
import { ExerciseDetailPage } from './ExerciseDetailPage';
import { MergeCustomExercisePage } from './MergeCustomExercisePage';

afterEach(() => cleanup());

const SHA = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5';
const TEST_LIBRARY: LibraryExercise[] = [
  {
    id: 'machine_chest_press',
    tier: 'default',
    name: { 'zh-TW': '坐姿胸推機', en: 'Machine Bench Press' },
    aliases: { 'zh-TW': ['機械式臥推', '胸推機'] },
    primaryMuscles: ['chest'],
    secondaryMuscles: ['triceps'],
    equipment: ['machine'],
    mechanic: 'compound',
    force: 'push',
    level: 'beginner',
    category: 'strength',
    loadType: 'load',
    defaultEquipmentProfileId: 'builtin:machine',
    unilateral: false,
    instructions: { 'zh-TW': ['調整座椅高度並向前推出把手。'], en: ['Adjust seat and press.'] },
    source: { name: 'free-exercise-db', id: 'Machine_Bench_Press', commit: SHA },
  },
  {
    id: 'bb_back_squat',
    tier: 'default',
    name: { 'zh-TW': '槓鈴背蹲舉', en: 'Barbell Squat' },
    primaryMuscles: ['quadriceps'],
    secondaryMuscles: ['glutes'],
    equipment: ['barbell'],
    mechanic: 'compound',
    force: 'push',
    level: 'beginner',
    category: 'strength',
    loadType: 'load',
    defaultEquipmentProfileId: 'builtin:kg_barbell',
    unilateral: false,
    instructions: { en: ['Squat down and stand up.'] },
    source: { name: 'free-exercise-db', id: 'Barbell_Squat', commit: SHA },
  },
];

describe('ExerciseDetailPage & MergeCustomExercisePage', () => {
  it('shows merge entry point ONLY for custom exercises, not for library exercises', async () => {
    const repo = newRepo();
    await withSettings(repo);
    const customId = `${CUSTOM_PREFIX}${uuidv7()}`;
    await repo.save('customExercises', {
      id: customId,
      name: { 'zh-TW': '機械式臥推' },
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      equipment: ['machine'],
      mechanic: 'compound',
      loadType: 'load',
      defaultEquipmentProfileId: null,
      unilateral: false,
      reportedAt: null,
    });

    const { unmount } = renderWithApp(<ExerciseDetailPage exerciseId={customId} />, {
      repo,
      library: TEST_LIBRARY,
    });
    expect(await screen.findByRole('link', { name: '合併到動作庫動作…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '編輯' })).toBeInTheDocument();
    unmount();

    renderWithApp(<ExerciseDetailPage exerciseId="machine_chest_press" />, {
      repo,
      library: TEST_LIBRARY,
    });
    expect(await screen.findByRole('heading', { name: '坐姿胸推機' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '合併到動作庫動作…' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '編輯' })).not.toBeInTheDocument();
  });

  it('completes similarity pick, conflict preview, backup-first atomic merge, and navigates with toast', async () => {
    const repo = newRepo();
    await withSettings(repo);
    const trainee = await repo.save('trainees', makeTrainee({ nickname: '虛構小練' }));
    const customId = `${CUSTOM_PREFIX}${uuidv7()}`;
    await repo.save('customExercises', {
      id: customId,
      name: { 'zh-TW': '機械式臥推' },
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      equipment: ['machine'],
      mechanic: 'compound',
      loadType: 'load',
      defaultEquipmentProfileId: null,
      unilateral: false,
      reportedAt: null,
    });
    await repo.save('programs', {
      id: uuidv7(),
      traineeId: trainee.id,
      isTemplate: false,
      name: '推拉課表',
      startDate: null,
      weeks: [
        {
          id: uuidv7(),
          index: 1,
          note: '',
          days: [
            {
              id: uuidv7(),
              index: 1,
              name: 'Day 1',
              slots: [
                {
                  id: uuidv7(),
                  order: 1,
                  exerciseId: customId,
                  supersetGroup: null,
                  equipmentProfileId: null,
                  note: '',
                  sets: [],
                },
              ],
            },
          ],
        },
      ],
    });
    await repo.save(
      'importAliases',
      makeImportAlias({
        source: 'gymwork',
        externalName: normalizeExerciseName('機械式臥推'),
        exerciseId: customId,
      }),
    );
    await repo.save(
      'sessions',
      makeSession(trainee.id, '2026-11-18', [], {
        title: '推日',
        entries: [
          {
            id: uuidv7(),
            slotId: null,
            exerciseId: customId,
            substitutedFrom: null,
            supersetGroup: null,
            equipmentProfileId: null,
            sets: [
              {
                id: uuidv7(),
                plannedSetId: null,
                type: 'working',
                target: null,
                actual: { reps: 10, load: { value: 45, unit: 'kg' }, rpe: null },
                completed: true,
                completedAt: '2026-11-18T10:00:00Z',
                note: '',
              },
            ],
          },
          {
            id: uuidv7(),
            slotId: null,
            exerciseId: 'machine_chest_press',
            substitutedFrom: null,
            supersetGroup: null,
            equipmentProfileId: null,
            sets: [],
          },
        ],
      }),
    );

    const exportBackup = vi.fn().mockResolvedValue('downloaded');

    renderWithApp(
      <Switch>
        <Route path="/exercises/:id/merge">
          {(p) => (
            <MergeCustomExercisePage
              exerciseId={decodeURIComponent(p.id)}
              exportBackup={exportBackup}
            />
          )}
        </Route>
        <Route path="/exercises/:id">
          {(p) => <ExerciseDetailPage exerciseId={decodeURIComponent(p.id)} />}
        </Route>
      </Switch>,
      {
        repo,
        library: TEST_LIBRARY,
        path: `/exercises/${encodeURIComponent(customId)}/merge`,
      },
    );

    // Step 1: Similarity pick shows Closest badge on 坐姿胸推機 and excludes self
    const topOption = await screen.findByRole('radio', { name: /坐姿胸推機.*最接近/ });
    expect(topOption).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /^機械式臥推/ })).not.toBeInTheDocument();

    fireEvent.click(topOption);

    // Step 2: Preview shows affected counts, e1RM recalculate, and same-session conflict
    expect(await screen.findByText('確認合併')).toBeInTheDocument();
    expect(screen.getByText('1 次')).toBeInTheDocument();
    expect(screen.getByText('1 份')).toBeInTheDocument();
    expect(screen.getByText('1 筆')).toBeInTheDocument();
    expect(screen.getByText('重新計算')).toBeInTheDocument();
    expect(screen.getByText('有 1 次訓練同時做了兩個動作')).toBeInTheDocument();
    expect(screen.getByText(/2026-11-18 推日/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '下載備份並合併' }));

    // Navigates to target exercise detail with success toast
    expect(await screen.findByText('已合併到「坐姿胸推機」，備份已下載')).toBeInTheDocument();
    expect(exportBackup).toHaveBeenCalledTimes(1);
    expect(await repo.list('customExercises')).toHaveLength(0);
    const allSessions = await repo.list('sessions');
    expect(allSessions[0]!.entries).toHaveLength(2);
    expect(allSessions[0]!.entries.every((e) => e.exerciseId === 'machine_chest_press')).toBe(true);
  });

  it('aborts without modifying IndexedDB when pre-merge backup download fails', async () => {
    const repo = newRepo();
    await withSettings(repo);
    const customId = `${CUSTOM_PREFIX}${uuidv7()}`;
    await repo.save('customExercises', {
      id: customId,
      name: { 'zh-TW': '機械式臥推' },
      primaryMuscles: [],
      secondaryMuscles: [],
      equipment: ['machine'],
      mechanic: null,
      loadType: 'load',
      defaultEquipmentProfileId: null,
      unilateral: false,
      reportedAt: null,
    });
    const exportBackup = vi.fn().mockRejectedValue(new Error('disk full'));

    renderWithApp(<MergeCustomExercisePage exerciseId={customId} exportBackup={exportBackup} />, {
      repo,
      library: TEST_LIBRARY,
    });

    fireEvent.click(await screen.findByRole('radio', { name: /坐姿胸推機/ }));
    fireEvent.click(await screen.findByRole('button', { name: '下載備份並合併' }));

    expect(
      await screen.findByText('備份下載失敗，已中止合併。現有資料未受影響。'),
    ).toBeInTheDocument();
    await waitFor(async () => {
      expect(await repo.get('customExercises', customId)).toBeDefined();
    });
  });

  it('aborts without modifying IndexedDB when pre-merge backup is cancelled by user', async () => {
    const repo = newRepo();
    await withSettings(repo);
    const trainee = await repo.save('trainees', makeTrainee({ nickname: '虛構取消者' }));
    const customId = `${CUSTOM_PREFIX}${uuidv7()}`;
    await repo.save('customExercises', {
      id: customId,
      name: { 'zh-TW': '機械式臥推' },
      primaryMuscles: [],
      secondaryMuscles: [],
      equipment: ['machine'],
      mechanic: null,
      loadType: 'load',
      defaultEquipmentProfileId: null,
      unilateral: false,
      reportedAt: null,
    });
    const session = await repo.save(
      'sessions',
      makeSession(trainee.id, '2026-11-20', [], {
        entries: [
          {
            id: uuidv7(),
            slotId: null,
            exerciseId: customId,
            substitutedFrom: null,
            supersetGroup: null,
            equipmentProfileId: null,
            sets: [],
          },
        ],
      }),
    );
    const exportBackup = vi.fn().mockResolvedValue('cancelled');

    renderWithApp(<MergeCustomExercisePage exerciseId={customId} exportBackup={exportBackup} />, {
      repo,
      library: TEST_LIBRARY,
    });

    fireEvent.click(await screen.findByRole('radio', { name: /坐姿胸推機/ }));
    const mergeBtn = screen.getByRole('button', { name: '下載備份並合併' });
    fireEvent.click(mergeBtn);

    expect(
      await screen.findByText('已取消備份，未進行合併。現有資料未受影響。'),
    ).toBeInTheDocument();
    expect(mergeBtn).toBeEnabled();
    await waitFor(async () => {
      expect(await repo.get('customExercises', customId)).toBeDefined();
      expect((await repo.get('sessions', session.id))!.entries[0]!.exerciseId).toBe(customId);
    });
  });
});
