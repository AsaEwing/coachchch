// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { uuidv7 } from '../../domain/ids';
import { createProgram, newSet, newSlot, updateDay } from '../../domain/program-ops';
import { makeSession, makeSet, makeTrainee } from '../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';

/**
 * Fictional trainee with a 3-exercise push day:
 * - bb_bench_press (3 × 8–12 @ 60 kg, builtin:kg_barbell)
 * - db_shoulder_press (3 × 8–12 @ 20 kg, builtin:kg_dumbbell)
 * - mach_leg_press (3 × 10–15 @ 120 kg, builtin:kg_machine)
 */
async function seedProgressionFixtures() {
  const repo = newRepo();
  await withSettings(repo);
  const trainee = await repo.save('trainees', makeTrainee({ nickname: '漸進小明' }));
  const base = createProgram({ name: '推日課表', weeks: 1, daysPerWeek: 1, traineeId: trainee.id });

  const makePlannedSlot = (
    order: number,
    exerciseId: string,
    equipmentProfileId: string,
    load: number,
    min: number,
    max: number,
  ) => {
    const slot = newSlot(order, exerciseId);
    const sets = [1, 2, 3].map((idx) => {
      const s = newSet(idx);
      return {
        ...s,
        target: {
          ...s.target,
          reps: { min, max },
          load: { value: load, unit: 'kg' as const },
          restSec: 90,
        },
      };
    });
    return { ...slot, equipmentProfileId, sets };
  };

  const program = await repo.save(
    'programs',
    updateDay(base, base.weeks[0]!.days[0]!.id, (d) => ({
      ...d,
      name: '推日 A',
      slots: [
        makePlannedSlot(1, 'bb_bench_press', 'builtin:kg_barbell', 60, 8, 12),
        makePlannedSlot(2, 'db_shoulder_press', 'builtin:kg_dumbbell', 20, 8, 12),
        makePlannedSlot(3, 'mach_leg_press', 'builtin:kg_machine', 120, 10, 15),
      ],
    })),
  );

  // Two earlier sessions:
  // - bench: last session all 3 sets hit 12 @ 60 kg -> increase-load (+2.5 kg -> 62.5 kg × 8)
  // - db_shoulder_press: last session 12/11/9 @ 20 kg -> increase-reps (20 kg × 12/12/10)
  // - mach_leg_press: two consecutive sessions below min (10) -> warn-below-min
  const sOlder = makeSession(trainee.id, '2026-08-01', [], {
    startedAt: '2026-08-01T10:00:00Z',
    entries: [
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: 'mach_leg_press',
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: 'builtin:kg_machine',
        sets: [
          makeSet({ actual: { reps: 9, load: { value: 120, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 9, load: { value: 120, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 8, load: { value: 120, unit: 'kg' }, rpe: null } }),
        ],
      },
    ],
  });
  const sLast = makeSession(trainee.id, '2026-08-08', [], {
    startedAt: '2026-08-08T10:00:00Z',
    entries: [
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: 'bb_bench_press',
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: 'builtin:kg_barbell',
        sets: [
          makeSet({ actual: { reps: 12, load: { value: 60, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 12, load: { value: 60, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 12, load: { value: 60, unit: 'kg' }, rpe: null } }),
        ],
      },
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: 'db_shoulder_press',
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: 'builtin:kg_dumbbell',
        sets: [
          makeSet({ actual: { reps: 12, load: { value: 20, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 11, load: { value: 20, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 9, load: { value: 20, unit: 'kg' }, rpe: null } }),
        ],
      },
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: 'mach_leg_press',
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: 'builtin:kg_machine',
        sets: [
          makeSet({ actual: { reps: 9, load: { value: 120, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 8, load: { value: 120, unit: 'kg' }, rpe: null } }),
          makeSet({ actual: { reps: 8, load: { value: 120, unit: 'kg' }, rpe: null } }),
        ],
      },
    ],
  });

  await repo.save('sessions', sOlder);
  await repo.save('sessions', sLast);
  return { repo, trainee, program };
}

describe('M14 auto-progression UI', () => {
  it('prefills suggestions, shows all 3 badge types, expands reason, and reverts/reapplies only uncompleted sets', async () => {
    const { repo, trainee } = await seedProgressionFixtures();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });

    fireEvent.click(await screen.findByRole('button', { name: /開始今天的訓練/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '開始訓練' }));

    // Top banner + all 3 badge types visible
    expect(await screen.findByText(/↑ 表示依上次表現自動帶入的建議/)).toBeInTheDocument();
    const loadBadge = screen.getByRole('button', { name: '↑ +2.5 kg' });
    const repsBadge = screen.getByRole('button', { name: '↑ 次數' });
    const warnBadge = screen.getByRole('button', { name: '⚠ 留意' });
    expect(loadBadge).toBeInTheDocument();
    expect(repsBadge).toBeInTheDocument();
    expect(warnBadge).toBeInTheDocument();

    // Check bench press card prefilled to 62.5 kg × 8 and highlighted
    const benchCard = loadBadge.closest('li')!;
    const benchWeights = within(benchCard).getAllByLabelText('重量（kg）') as HTMLInputElement[];
    const benchReps = within(benchCard).getAllByLabelText('次數') as HTMLInputElement[];
    expect(benchWeights.map((i) => i.value)).toEqual(['62.5', '62.5', '62.5']);
    expect(benchReps.map((i) => i.value)).toEqual(['8', '8', '8']);
    expect(benchWeights[0]).toHaveAttribute('data-suggested', 'true');

    // Complete set 1 before reverting — revert must NOT alter completed set 1
    const benchChecks = within(benchCard).getAllByRole('button', { name: '完成這組' });
    fireEvent.click(benchChecks[0]!);
    expect(await within(benchCard).findByRole('button', { name: '取消完成' })).toBeInTheDocument();

    // Open reason popover on bench press and click "改回上次的值"
    fireEvent.click(loadBadge);
    expect(within(benchCard).getByText(/上次 3 組都做到 12 下（範圍上限）/)).toBeInTheDocument();
    fireEvent.click(within(benchCard).getByRole('button', { name: '改回上次的值' }));

    // Set 1 stays 62.5 × 8 (completed); sets 2 & 3 revert to 60 × 12; badge becomes "已改回上次"
    expect(within(benchCard).getByRole('button', { name: '已改回上次' })).toBeInTheDocument();
    expect(
      (within(benchCard).getAllByLabelText('重量（kg）') as HTMLInputElement[]).map((i) => i.value),
    ).toEqual(['62.5', '60', '60']);
    expect(
      (within(benchCard).getAllByLabelText('次數') as HTMLInputElement[]).map((i) => i.value),
    ).toEqual(['8', '12', '12']);

    // Reopen badge and click "套用建議" -> sets 2 & 3 return to 62.5 × 8
    fireEvent.click(within(benchCard).getByRole('button', { name: '已改回上次' }));
    expect(within(benchCard).getByText('已改回上次的重量與次數。')).toBeInTheDocument();
    fireEvent.click(within(benchCard).getByRole('button', { name: '套用建議' }));
    expect(within(benchCard).getByRole('button', { name: '↑ +2.5 kg' })).toBeInTheDocument();
    expect(
      (within(benchCard).getAllByLabelText('重量（kg）') as HTMLInputElement[]).map((i) => i.value),
    ).toEqual(['62.5', '62.5', '62.5']);

    // Expand warn-below-min popover and close with "好"
    fireEvent.click(warnBadge);
    expect(screen.getByText(/已連續兩次有組低於 10 下（範圍下限）/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '好' }));
    expect(screen.queryByText(/已連續兩次有組低於 10 下（範圍下限）/)).not.toBeInTheDocument();
  });

  it('does not overwrite manual edits when reopening an in-progress session', async () => {
    const { repo, trainee } = await seedProgressionFixtures();
    const firstRender = renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });

    fireEvent.click(await screen.findByRole('button', { name: /開始今天的訓練/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: '開始訓練' }),
    );

    const loadBadge = await screen.findByRole('button', { name: '↑ +2.5 kg' });
    const benchCard = loadBadge.closest('li')!;
    const firstWeight = within(benchCard).getAllByLabelText('重量（kg）')[0] as HTMLInputElement;
    expect(firstWeight.value).toBe('62.5');

    // Manually edit set 1 weight to 65 kg
    fireEvent.change(firstWeight, { target: { value: '65' } });
    fireEvent.blur(firstWeight);

    let sessionId = '';
    await waitFor(async () => {
      const list = await repo.list('sessions');
      const live = list.find((s) => s.status === 'in_progress');
      expect(live?.entries[0]?.sets[0]?.actual.load?.value).toBe(65);
      sessionId = live!.id;
    });

    // Unmount and reopen the exact same in-progress session
    firstRender.unmount();
    renderWithApp(<App />, { repo, path: `/sessions/${sessionId}` });

    const reopenedBadge = await screen.findByRole('button', { name: '↑ +2.5 kg' });
    const reopenedCard = reopenedBadge.closest('li')!;
    const reopenedWeights = within(reopenedCard).getAllByLabelText(
      '重量（kg）',
    ) as HTMLInputElement[];
    expect(reopenedWeights.map((i) => i.value)).toEqual(['65', '62.5', '62.5']);
  });

  it('toggles auto-progression off in Settings and skips prefilling / badges on the next session', async () => {
    const { repo, trainee } = await seedProgressionFixtures();
    const settingsView = renderWithApp(<App />, { repo, path: '/settings' });

    const toggle = await screen.findByRole('switch', { name: '自動加重建議' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('規則：雙重漸進')).toBeInTheDocument();

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    expect(await repo.getAutoProgression()).toBe(false);

    settingsView.unmount();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    fireEvent.click(await screen.findByRole('button', { name: /開始今天的訓練/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: '開始訓練' }),
    );

    await screen.findByRole('heading', { name: '槓鈴臥推' });
    expect(screen.queryByText(/↑ 表示依上次表現自動帶入的建議/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /↑/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /⚠/ })).not.toBeInTheDocument();

    const benchHeading = screen.getByRole('heading', { name: '槓鈴臥推' });
    const benchCard = benchHeading.closest('li')!;
    expect(
      (within(benchCard).getAllByLabelText('重量（kg）') as HTMLInputElement[]).map((i) => i.value),
    ).toEqual(['60', '60', '60']);
    expect(
      (within(benchCard).getAllByLabelText('次數') as HTMLInputElement[]).map((i) => i.value),
    ).toEqual(['8', '8', '8']);
  });
});
