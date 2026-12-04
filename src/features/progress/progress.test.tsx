// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { uuidv7 } from '../../domain/ids';
import { createProgram } from '../../domain/program-ops';
import { makeSession, makeSet, makeTrainee } from '../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';

// jsdom has no canvas; the table under the chart carries the same data.
vi.mock('./TrendChart', () => ({ default: () => <div data-testid="chart" /> }));

const set = (reps: number, value: number, over = {}) =>
  makeSet({ actual: { reps, load: { value, unit: 'kg' }, rpe: null }, ...over });

async function seeded() {
  const repo = newRepo();
  await withSettings(repo);
  const trainee = await repo.save('trainees', makeTrainee({ nickname: '小明' }));
  const program = await repo.save(
    'programs',
    createProgram({ name: '入門', weeks: 1, daysPerWeek: 2, traineeId: trainee.id }),
  );
  const day1 = program.weeks[0]!.days[0]!;
  const target = { reps: 5, load: { value: 100, unit: 'kg' as const }, rpe: null };
  const first = await repo.save(
    'sessions',
    makeSession(
      trainee.id,
      '2026-11-02',
      [
        set(5, 100, { plannedSetId: uuidv7(), target }),
        set(4, 100, { plannedSetId: uuidv7(), target }),
      ],
      { programId: program.id, weekId: program.weeks[0]!.id, dayId: day1.id },
    ),
  );
  const second = await repo.save(
    'sessions',
    makeSession(trainee.id, '2026-11-09', [set(5, 110), set(15, 60)]),
  );
  return { repo, trainee, program, first, second };
}

describe('progress', () => {
  it('shows program completion and the session history on the trainee page', async () => {
    const { repo, trainee, second } = await seeded();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    const completion = await screen.findByRole('region', { name: '課程完成度' });
    // Sessions load after programs; wait for them before reading the rates.
    expect(await within(completion).findByText('訓練日 1 / 2')).toBeInTheDocument();
    expect(within(completion).getByText('完成率 100%')).toBeInTheDocument();
    expect(within(completion).getByText('達成率 50%')).toBeInTheDocument();

    const history = screen.getByRole('region', { name: '訓練歷史' });
    const links = within(history).getAllByRole('link');
    expect(links[0]).toHaveTextContent('2026年11月9日');
    expect(links[0]).toHaveTextContent('自由訓練');
    expect(links[1]).toHaveTextContent('W1D1');
    expect(links[0]).toHaveAttribute('href', `/sessions/${second.id}`);
  });

  it('paginates large session histories with a Show more button', async () => {
    const { repo, trainee } = await seeded();
    for (let i = 1; i <= 23; i++) {
      await repo.save('sessions', {
        id: uuidv7(),
        traineeId: trainee.id,
        programId: null,
        weekId: null,
        dayId: null,
        date: `2026-10-${String(i).padStart(2, '0')}`,
        startedAt: null,
        endedAt: null,
        status: 'completed',
        bodyweight: null,
        note: '',
        entries: [],
      });
    }
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    const history = await screen.findByRole('region', { name: '訓練歷史' });
    expect(within(history).getAllByRole('link')).toHaveLength(20);
    const moreBtn = within(history).getByRole('button', { name: '顯示更多（還有 5 筆）' });
    fireEvent.click(moreBtn);
    expect(within(history).getAllByRole('link')).toHaveLength(25);
    expect(within(history).queryByRole('button', { name: /顯示更多/ })).not.toBeInTheDocument();
  });

  it('lists trained exercises and shows the e1RM trend with PRs and formula switch', async () => {
    const { repo, trainee } = await seeded();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}/progress` });
    const weeks = await screen.findByRole('region', { name: '每週各肌群組數' });
    expect(weeks).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('link', { name: /槓鈴背蹲舉/ }));

    expect(await screen.findByTestId('chart')).toBeInTheDocument();
    expect(screen.getByText('最佳重量 110 kg')).toBeInTheDocument();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('2026年11月9日');
    expect(rows[1]).toHaveTextContent('128.3');
    expect(rows[1]).toHaveTextContent('PR');
    expect(rows[2]).toHaveTextContent('116.7');

    fireEvent.change(screen.getByLabelText('公式'), { target: { value: 'brzycki' } });
    expect(within(screen.getByRole('table')).getAllByRole('row')[2]).toHaveTextContent('112.5');

    fireEvent.change(screen.getByLabelText('指標'), { target: { value: 'volume' } });
    expect(within(screen.getByRole('table')).getAllByRole('row')[1]).toHaveTextContent('1,450');
  });

  it('calculates 1RM with both formulas and a percentage table', async () => {
    const repo = newRepo();
    await withSettings(repo);
    renderWithApp(<App />, { repo, path: '/tools/1rm' });
    fireEvent.change(await screen.findByLabelText('重量'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('次數'), { target: { value: '5' } });
    expect((await screen.findByText('Epley')).nextSibling).toHaveTextContent('116.7 kg');
    expect(screen.getByText('Brzycki').nextSibling).toHaveTextContent('112.5 kg');
    expect(screen.getByText('平均').nextSibling).toHaveTextContent('114.6 kg');
    expect(screen.getByRole('rowheader', { name: '50%' }).nextSibling).toHaveTextContent('58.3 kg');
  });

  it('shows each completed set’s e1RM while logging', async () => {
    const { repo, first } = await seeded();
    renderWithApp(<App />, { repo, path: `/sessions/${first.id}` });
    expect(await screen.findByText('e1RM 116.7 kg')).toBeInTheDocument();
    expect(screen.getByText('e1RM 113.3 kg')).toBeInTheDocument();
  });
});
