// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { addDays } from '../../domain/dates';
import { uuidv7 } from '../../domain/ids';
import { makeSession, makeSet, makeTrainee } from '../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';
import { todayLocal } from '../trainees/draft';

async function seeded() {
  const repo = newRepo();
  await withSettings(repo);
  const trainee = await repo.save('trainees', makeTrainee({ nickname: '小明' }));
  const today = todayLocal();
  const lastWeekDay = addDays(today, -7);

  // This week: 10 bench press working sets (+1 warmup excluded) + 2 unmapped custom sets
  const customId = `custom:${uuidv7()}`;
  await repo.save('customExercises', {
    id: customId,
    name: { 'zh-TW': '自訂伸展' },
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    mechanic: null,
    loadType: 'time',
    defaultEquipmentProfileId: null,
    unilateral: false,
    reportedAt: null,
  });

  await repo.save(
    'sessions',
    makeSession(trainee.id, today, [], {
      entries: [
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: 'bb_bench_press',
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [
            makeSet({ type: 'warmup', completed: true }),
            ...Array.from({ length: 10 }, () => makeSet({ completed: true })),
          ],
        },
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: customId,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [makeSet({ completed: true }), makeSet({ completed: true })],
        },
      ],
    }),
  );

  // Last week: 6 squat working sets
  await repo.save(
    'sessions',
    makeSession(
      trainee.id,
      lastWeekDay,
      Array.from({ length: 6 }, () => makeSet({ completed: true })),
      {},
      'bb_back_squat',
    ),
  );

  return { repo, trainee };
}

describe('analysis page', () => {
  it('shows weekly muscle rings, switches weeks, toggles help, and opens anatomy diagram', async () => {
    const { repo, trainee } = await seeded();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}/analysis` });

    expect(await screen.findByText('1 / 15 個肌群已達標')).toBeInTheDocument();
    expect(screen.getByText('2 組未對應肌群')).toBeInTheDocument();

    // Toggle help
    fireEvent.click(screen.getByRole('button', { name: '怎麼計算？' }));
    expect(screen.getByText(/只算已完成的正式組/)).toBeInTheDocument();

    // Click Chest ring card -> opens anatomy dialog
    fireEvent.click(screen.getByRole('button', { name: /10\s*\/ 10 組.*胸.*達標/ }));
    const diagram = await screen.findByRole('dialog', { name: '胸' });
    expect(within(diagram).getByRole('img', { name: '人體正面肌群位置圖' })).toBeInTheDocument();
    expect(within(diagram).getByRole('img', { name: '人體背面肌群位置圖' })).toBeInTheDocument();
    expect(within(diagram).getByText(/胸大肌/)).toBeInTheDocument();
    fireEvent.click(within(diagram).getByRole('button', { name: '關閉' }));

    // Switch to last week -> squat has 6/10 sets (under), unmapped note disappears
    fireEvent.click(screen.getByRole('button', { name: '上週' }));
    expect(screen.getByText('0 / 15 個肌群已達標')).toBeInTheDocument();
    expect(screen.queryByText(/未對應肌群/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /6\s*\/ 10 組.*股四頭肌.*不足/ }),
    ).toBeInTheDocument();
  });

  it('edits trainee-specific targets, resets to default, and edits global default targets', async () => {
    const { repo, trainee } = await seeded();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}/analysis` });
    expect(await screen.findByText('1 / 15 個肌群已達標')).toBeInTheDocument();

    // Raise Chest target from 10 to 12 for this trainee -> 10/12 becomes "不足"
    fireEvent.click(screen.getByRole('button', { name: '調整目標' }));
    const dialog = await screen.findByRole('dialog', { name: '每週目標組數' });
    fireEvent.click(within(dialog).getByRole('button', { name: '胸目標加 1 組' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '胸目標加 1 組' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }));

    await waitFor(async () => {
      const saved = await repo.get('trainees', trainee.id);
      expect(saved?.weeklyMuscleTargets).toEqual({ chest: 12 });
    });
    expect(await screen.findByText('0 / 15 個肌群已達標')).toBeInTheDocument();

    // Reopen -> reset trainee to default clears override
    fireEvent.click(screen.getByRole('button', { name: '調整目標' }));
    const dialog2 = await screen.findByRole('dialog', { name: '每週目標組數' });
    fireEvent.click(within(dialog2).getByRole('button', { name: '這位學生改回使用預設' }));
    await waitFor(async () => {
      const saved = await repo.get('trainees', trainee.id);
      expect(saved?.weeklyMuscleTargets).toBeUndefined();
    });
    expect(await screen.findByText('1 / 15 個肌群已達標')).toBeInTheDocument();

    // Edit global default targets ("所有學生（預設）")
    fireEvent.click(screen.getByRole('button', { name: '調整目標' }));
    const dialog3 = await screen.findByRole('dialog', { name: '每週目標組數' });
    fireEvent.click(within(dialog3).getByRole('button', { name: '所有學生（預設）' }));
    fireEvent.click(within(dialog3).getByRole('button', { name: '胸目標減 1 組' }));
    fireEvent.click(within(dialog3).getByRole('button', { name: '儲存' }));
    await waitFor(async () => {
      expect((await repo.getSettings()).weeklyMuscleTargets).toEqual({ chest: 9 });
    });
  });
});
