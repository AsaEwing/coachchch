// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Component tests for M13 Onboarding (language/theme/advanced), TodayPage, SoloProgramsPage, and mode switching.
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { createProgram, newSlot } from '../../domain/program-ops';
import { makeSession, makeSet, makeTrainee } from '../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';

describe('M13 Personal mode, Onboarding & BottomNav', () => {
  it('switches language and theme live on Onboarding and supports Advanced setup', async () => {
    const { repo } = renderWithApp(<App />);
    expect(await screen.findByRole('heading', { name: '開始之前' })).toBeInTheDocument();

    // Switch language to English immediately (default self name "我" switches to "Me")
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('heading', { name: 'Before you start' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toHaveValue('Me');

    // Switch back to Traditional Chinese and pick Shusha light theme
    fireEvent.click(screen.getByRole('button', { name: '繁體中文（台灣）' }));
    fireEvent.click(screen.getByRole('button', { name: '朱砂' }));
    fireEvent.click(screen.getByRole('button', { name: '淺色' }));
    await waitFor(() => {
      expect(document.documentElement.dataset.palette).toBe('shusha');
      expect(document.documentElement.dataset.theme).toBe('light');
    });

    // Open Advanced setup, set lb + bodyweight + skip program
    fireEvent.click(screen.getByRole('button', { name: /進階設定/ }));
    expect(screen.getByRole('heading', { name: /進階設定/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'lb' }));
    fireEvent.change(screen.getByLabelText(/體重/), { target: { value: '165' } });
    fireEvent.click(screen.getByRole('button', { name: /先跳過/ }));
    fireEvent.click(screen.getByRole('button', { name: '完成' }));

    expect(await screen.findByRole('heading', { name: '今天', level: 2 })).toBeInTheDocument();
    expect(await repo.getSettings()).toMatchObject({ mode: 'solo', displayUnit: 'lb' });
    const [self] = await repo.list('trainees');
    expect(self?.bodyMetrics[0]?.bodyweight).toEqual({ value: 165, unit: 'lb' });
  });

  it('shows active program next workout on TodayPage, allows switching day, and starts a session', async () => {
    const { repo } = renderWithApp(<App />);
    const self = await repo.save('trainees', makeTrainee({ nickname: '虛構阿明' }));
    const progDraft = createProgram({
      name: '推拉腿',
      weeks: 2,
      daysPerWeek: 2,
      traineeId: self.id,
    });
    progDraft.weeks[0]!.days[0]!.name = '推日';
    progDraft.weeks[0]!.days[0]!.slots = [newSlot(1, 'bb_bench_press')];
    progDraft.weeks[0]!.days[1]!.name = '拉日';
    progDraft.weeks[0]!.days[1]!.slots = [newSlot(1, 'db_curl')];
    const prog = await repo.save('programs', progDraft);
    await repo.save(
      'sessions',
      makeSession(self.id, '2026-12-04', [makeSet()], {
        programId: prog.id,
        dayId: prog.weeks[0]!.days[0]!.id,
        status: 'completed',
      }),
    );
    await withSettings(repo, { mode: 'solo', ownerName: '虛構阿明' });

    // Next day after D1 should be W1D2 拉日
    expect(await screen.findByRole('heading', { name: 'W1D2 拉日' })).toBeInTheDocument();
    expect(screen.getByText('啞鈴彎舉')).toBeInTheDocument();

    // Switch day to W1D1 推日
    fireEvent.click(screen.getByRole('button', { name: '換一天' }));
    fireEvent.click(await screen.findByRole('button', { name: /W1D1 推日/ }));
    expect(await screen.findByRole('heading', { name: 'W1D1 推日' })).toBeInTheDocument();
    expect(screen.getByText('槓鈴臥推')).toBeInTheDocument();

    // Start workout directly from Today card
    fireEvent.click(screen.getByRole('button', { name: '開始訓練' }));
    expect(await screen.findByRole('button', { name: '結束訓練' })).toBeInTheDocument();
  });

  it('switches between coach and solo mode without losing trainees and lets coach choose self trainee', async () => {
    const repo = newRepo();
    const a = await repo.save('trainees', makeTrainee({ nickname: '學員甲' }));
    const b = await repo.save('trainees', makeTrainee({ nickname: '學員乙' }));
    await withSettings(repo, { mode: 'coach', ownerName: '測試教練' });
    renderWithApp(<App />, { repo, path: '/settings' });

    expect(
      await screen.findByRole('heading', { name: '設定', level: 2 }, { timeout: 5000 }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '我自己練' }));

    const selfPicker = await screen.findByLabelText('作為「自己」的學生');
    await waitFor(async () => {
      expect(selfPicker).toHaveValue(a.id);
      expect(await repo.getSoloTraineeId()).toBe(a.id);
    });
    fireEvent.change(selfPicker, { target: { value: b.id } });

    await waitFor(async () => {
      expect(await repo.getSoloTraineeId()).toBe(b.id);
      expect(selfPicker).toHaveValue(b.id);
    });
    expect(await repo.list('trainees')).toHaveLength(2);

    // Switch back to coach mode — both trainees still exist
    fireEvent.click(await screen.findByRole('button', { name: '我是教練' }));
    await waitFor(async () => {
      expect((await repo.getSettings()).mode).toBe('coach');
    });
    expect(await repo.list('trainees')).toHaveLength(2);
  });
});
