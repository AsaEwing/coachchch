// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { createProgram, newSlot, updateDay } from '../../domain/program-ops';
import { makeTrainee } from '../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';
import { todayLocal } from '../trainees/draft';

/** Fictional trainee with a one-day program: A1 squat + A2 bench as a superset. */
async function seeded() {
  const repo = newRepo();
  await withSettings(repo);
  const trainee = await repo.save('trainees', makeTrainee({ nickname: '小明' }));
  const base = createProgram({ name: '超級組', weeks: 1, daysPerWeek: 2, traineeId: trainee.id });
  const withSlots = updateDay(base, base.weeks[0]!.days[0]!.id, (d) => ({
    ...d,
    slots: ['bb_back_squat', 'bb_bench_press'].map((ex, i) => {
      const slot = newSlot(i + 1, ex);
      return {
        ...slot,
        supersetGroup: 'A',
        sets: slot.sets.map((s) => ({
          ...s,
          target: {
            ...s.target,
            reps: { min: 5, max: 5 },
            load: { value: 60, unit: 'kg' as const },
            rpe: 8,
            restSec: 120,
          },
        })),
      };
    }),
  }));
  const program = await repo.save('programs', withSlots);
  return { repo, trainee, program };
}

async function startFromTraineePage(repo: Awaited<ReturnType<typeof seeded>>['repo'], id: string) {
  renderWithApp(<App />, { repo, path: `/trainees/${id}` });
  fireEvent.click(await screen.findByRole('button', { name: /開始今天的訓練/ }));
  return screen.findByRole('dialog');
}

describe('sessions', () => {
  it('starts from the trainee page, updates live volume, and rests only after the last superset exercise', async () => {
    const { repo, trainee, program } = await seeded();
    const dialog = await startFromTraineePage(repo, trainee.id);
    fireEvent.click(within(dialog).getByRole('button', { name: '開始訓練' }));
    expect(await screen.findByRole('heading', { name: '槓鈴背蹲舉' })).toBeInTheDocument();
    expect(screen.getByText(/總訓練量 0 kg/)).toBeInTheDocument();

    const [first, second] = screen.getAllByRole('button', { name: '完成這組' });
    fireEvent.click(first!);
    expect(await screen.findByRole('button', { name: '取消完成' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText(/總訓練量 300 kg/)).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();

    fireEvent.click(second!);
    expect(await screen.findByRole('timer')).toHaveTextContent('2:00');
    expect(screen.getByText(/總訓練量 600 kg/)).toBeInTheDocument();

    await waitFor(async () => {
      const [session] = await repo.list('sessions');
      expect(session).toMatchObject({
        programId: program.id,
        status: 'in_progress',
        date: todayLocal(),
      });
      expect(session!.entries.flatMap((e) => e.sets).every((s) => s.completed)).toBe(true);
      expect(session!.entries[0]!.sets[0]!.actual).toMatchObject({
        reps: 5,
        load: { value: 60, unit: 'kg' },
      });
    });

    fireEvent.click(screen.getByRole('button', { name: '跳過' }));
    await waitFor(() => expect(screen.queryByRole('timer')).not.toBeInTheDocument());
  });

  it('shows focused-row tweak bar, toggles RPE help, and adjusts in-session rest without modifying program', async () => {
    const { repo, trainee, program } = await seeded();
    const dialog = await startFromTraineePage(repo, trainee.id);
    fireEvent.click(within(dialog).getByRole('button', { name: '開始訓練' }));
    await screen.findByRole('heading', { name: '槓鈴背蹲舉' });

    // Tweak bar is hidden until a row is focused
    expect(screen.queryByRole('button', { name: '增加重量' })).not.toBeInTheDocument();
    const firstWeight = screen.getAllByLabelText('重量（kg）')[0]!;
    fireEvent.focus(firstWeight);
    expect(screen.getByRole('button', { name: '增加重量' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '增加次數' })).toBeInTheDocument();

    // Click RPE help trigger
    fireEvent.click(screen.getAllByRole('button', { name: 'RPE 說明' })[0]!);
    expect(screen.getByText(/RPE ≈ 10 − RIR/)).toBeInTheDocument();

    // Complete superset so rest timer starts, then open rest adjust sheet
    const [first, second] = screen.getAllByRole('button', { name: '完成這組' });
    fireEvent.click(first!);
    fireEvent.click(second!);
    const timer = await screen.findByRole('timer');
    fireEvent.click(within(timer).getByRole('button', { name: /休息中/ }));

    const sheet = await screen.findByRole('dialog', { name: '調整這次訓練的休息時間' });
    expect(within(sheet).getByText('只影響這次訓練，不會改到課表。')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: '180s' }));
    fireEvent.click(within(sheet).getByRole('button', { name: '今天所有動作' }));
    fireEvent.click(within(sheet).getByRole('button', { name: '套用' }));

    await waitFor(async () => {
      const [session] = await repo.list('sessions');
      expect(session!.restSecOverride).toBe(180);
      const savedProgram = await repo.get('programs', program.id);
      expect(savedProgram!.weeks[0]!.days[0]!.slots[0]!.sets[0]!.target.restSec).toBe(120);
    });
  });

  it('backfills a past date', async () => {
    const { repo, trainee } = await seeded();
    const dialog = await startFromTraineePage(repo, trainee.id);
    fireEvent.change(within(dialog).getByLabelText('訓練日期'), {
      target: { value: '2026-01-05' },
    });
    expect(within(dialog).getByText('補登過去日期的訓練')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '開始訓練' }));
    await screen.findByRole('heading', { name: '槓鈴背蹲舉' });
    const [session] = await repo.list('sessions');
    expect(session!.date).toBe('2026-01-05');
  });

  it('saves the rest alert switches from the session settings menu', async () => {
    const { repo, trainee } = await seeded();
    const dialog = await startFromTraineePage(repo, trainee.id);
    fireEvent.click(within(dialog).getByRole('button', { name: '開始訓練' }));
    await screen.findByRole('heading', { name: '槓鈴背蹲舉' });
    fireEvent.click(screen.getByRole('button', { name: '訓練設定' }));
    const settingsDialog = await screen.findByRole('dialog', { name: '訓練設定' });
    fireEvent.click(within(settingsDialog).getByRole('checkbox', { name: '震動' }));
    await waitFor(async () =>
      expect((await repo.getSettings())?.restAlert).toEqual({ vibrate: false, sound: true }),
    );
  });

  it('offers to resume an in-progress session, and finishing advances the program', async () => {
    const { repo, trainee } = await seeded();
    const dialog = await startFromTraineePage(repo, trainee.id);
    fireEvent.click(within(dialog).getByRole('button', { name: '開始訓練' }));
    fireEvent.click(await screen.findByRole('link', { name: /小明/ }));
    fireEvent.click(await screen.findByRole('link', { name: /繼續訓練/ }));

    fireEvent.click(await screen.findByRole('button', { name: '結束訓練' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '結束訓練' }),
    );
    expect(
      await screen.findByRole('button', { name: /開始今天的訓練（W1D2）/ }),
    ).toBeInTheDocument();
    const [session] = await repo.list('sessions');
    expect(session).toMatchObject({ status: 'completed' });
    expect(session!.endedAt).not.toBeNull();
  });
});
