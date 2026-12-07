// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Switch } from 'wouter';
import { makeTrainee } from '../../domain/test-fixtures';
import { GYMWORK_SAMPLE, HEVY_SAMPLE } from '../../domain/text-import/fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';
import { SessionPage } from '../sessions/SessionPage';
import { TextImportPage } from './TextImportPage';

afterEach(() => cleanup());

async function setupSolo() {
  const repo = newRepo();
  const self = makeTrainee({ id: '018f0000-0000-7000-8000-000000000001', nickname: '小練' });
  await repo.save('trainees', self);
  await repo.setSoloTraineeId(self.id);
  await withSettings(repo, { mode: 'solo', ownerName: '小練' });
  return { repo, self };
}

async function setupCoach() {
  const repo = newRepo();
  const alice = makeTrainee({ id: '018f0000-0000-7000-8000-000000000011', nickname: '阿明' });
  const bob = makeTrainee({ id: '018f0000-0000-7000-8000-000000000012', nickname: '小美' });
  await repo.save('trainees', alice);
  await repo.save('trainees', bob);
  await withSettings(repo, { mode: 'coach', ownerName: '測試教練' });
  return { repo, alice, bob };
}

describe('TextImportPage', () => {
  it('completes solo Hevy import with mapping override, skip, backup, alias memory, and duplicate warning', async () => {
    const { repo, self } = await setupSolo();
    const exportBackup = vi.fn().mockResolvedValue('downloaded');

    const { unmount } = renderWithApp(
      <Switch>
        <Route path="/settings/import-text">
          <TextImportPage exportBackup={exportBackup} />
        </Route>
        <Route path="/sessions/:id">{(p) => <SessionPage sessionId={p.id} />}</Route>
      </Switch>,
      { repo, path: '/settings/import-text' },
    );

    const textarea = await screen.findByLabelText('貼上分享文字…');
    fireEvent.change(textarea, { target: { value: HEVY_SAMPLE } });

    expect(screen.getByText('辨識為 Hevy：6 個動作、30 組')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '解析' }));

    // Screen 2: Preview
    expect(await screen.findByText('第二天 拉-背肩')).toBeInTheDocument();
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(6);

    // Override first exercise to an existing library exercise via search in sheet
    const firstCard = cards[0]!;
    fireEvent.click(within(firstCard).getByRole('button'));
    const searchInput = await screen.findByLabelText('搜尋動作庫…');
    fireEvent.change(searchInput, { target: { value: '槓鈴臥推' } });
    fireEvent.click(await screen.findByRole('button', { name: '槓鈴臥推' }));
    expect(within(firstCard).getByText('已選擇')).toBeInTheDocument();
    expect(within(firstCard).getByText('槓鈴臥推')).toBeInTheDocument();

    // Skip second exercise
    const secondCard = cards[1]!;
    fireEvent.click(within(secondCard).getByRole('button'));
    fireEvent.click(await screen.findByRole('button', { name: '略過這個動作，不匯入' }));
    expect(within(secondCard).getByText('略過')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Screen 3: Confirm (solo auto-selected)
    expect(await screen.findByText('小練（個人模式自動選定）')).toBeInTheDocument();
    expect(screen.getByText('5 個（略過 1）')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '匯入 26 組' }));

    // Redirected to /sessions/:id?imported=1 with completion banner
    expect(await screen.findByText('已下載備份並完成匯入！')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '第二天 拉-背肩' })).toBeInTheDocument();
    expect(exportBackup).toHaveBeenCalledTimes(1);

    const sessions = await repo.sessionsOf(self.id);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.entries).toHaveLength(5);
    expect(sessions[0]!.entries[0]!.exerciseId).toBe('bb_bench_press');
    expect(sessions[0]!.entries[1]!.sets[1]!.actual.load).toEqual({ value: 36.25, unit: 'kg' });
    expect(sessions[0]!.startedAt).toMatch(/^2026-08-13T20:21:00/);
    expect(sessions[0]!.endedAt).toBeNull();

    const aliases = await repo.list('importAliases');
    expect(aliases.some((a) => a.exerciseId === 'bb_bench_press')).toBe(true);

    const customs = await repo.list('customExercises');
    expect(customs).toHaveLength(4);

    // Re-open import flow with the exact same Hevy text: remembered alias + duplicate warning
    unmount();
    renderWithApp(<TextImportPage exportBackup={exportBackup} />, {
      repo,
      path: '/settings/import-text',
    });

    const textarea2 = await screen.findByLabelText('貼上分享文字…');
    fireEvent.change(textarea2, { target: { value: HEVY_SAMPLE } });
    fireEvent.click(screen.getByRole('button', { name: '解析' }));

    const cards2 = await screen.findAllByRole('article');
    expect(within(cards2[0]!).getByText('已記住')).toBeInTheDocument();
    expect(within(cards2[0]!).getByText('槓鈴臥推')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(await screen.findByText('可能重複')).toBeInTheDocument();

    // Choosing "不要匯入" swaps CTA to skip without writing a second session
    fireEvent.click(screen.getByRole('button', { name: '不要匯入' }));
    fireEvent.click(screen.getByRole('button', { name: '不匯入，返回' }));
    expect(await repo.sessionsOf(self.id)).toHaveLength(1);
  });

  it('requires selecting a trainee in coach mode before importing', async () => {
    const { repo, alice } = await setupCoach();
    const exportBackup = vi.fn().mockResolvedValue('downloaded');

    renderWithApp(<TextImportPage exportBackup={exportBackup} />, {
      repo,
      path: '/settings/import-text',
    });

    const textarea = await screen.findByLabelText('貼上分享文字…');
    fireEvent.change(textarea, { target: { value: GYMWORK_SAMPLE } });
    fireEvent.click(screen.getByRole('button', { name: '解析' }));
    fireEvent.click(await screen.findByRole('button', { name: '下一步' }));

    const importBtn = await screen.findByRole('button', { name: '匯入 9 組' });
    expect(importBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: '阿明' }));
    expect(importBtn).toBeEnabled();

    fireEvent.click(importBtn);
    await waitFor(async () => {
      const sessions = await repo.sessionsOf(alice.id);
      expect(sessions).toHaveLength(1);
      expect(sessions[0]!.startedAt).toBeNull();
      expect(sessions[0]!.endedAt).toBeNull();
      expect(sessions[0]!.durationMin).toBe(111);
    });
  });

  it('aborts import and leaves IndexedDB untouched if pre-import backup throws', async () => {
    const { repo, self } = await setupSolo();
    const exportBackup = vi.fn().mockRejectedValue(new Error('disk full'));

    renderWithApp(<TextImportPage exportBackup={exportBackup} />, {
      repo,
      path: '/settings/import-text',
    });

    const textarea = await screen.findByLabelText('貼上分享文字…');
    fireEvent.change(textarea, { target: { value: GYMWORK_SAMPLE } });
    fireEvent.click(screen.getByRole('button', { name: '解析' }));
    fireEvent.click(await screen.findByRole('button', { name: '下一步' }));
    fireEvent.click(await screen.findByRole('button', { name: '匯入 9 組' }));

    expect(
      await screen.findByText('備份下載失敗，已中止匯入。現有資料未受影響。'),
    ).toBeInTheDocument();
    expect(await repo.sessionsOf(self.id)).toHaveLength(0);
    expect(await repo.list('customExercises')).toHaveLength(0);
    expect(await repo.list('importAliases')).toHaveLength(0);
  });

  it('rolls back customExercises and sessions atomically if writing importAliases fails', async () => {
    const { repo, self } = await setupSolo();
    const exportBackup = vi.fn().mockResolvedValue('downloaded');
    const failWrite = () => {
      throw new Error('alias write failed');
    };
    repo.db.importAliases.hook('creating', failWrite);

    try {
      renderWithApp(<TextImportPage exportBackup={exportBackup} />, {
        repo,
        path: '/settings/import-text',
      });

      const textarea = await screen.findByLabelText('貼上分享文字…');
      fireEvent.change(textarea, { target: { value: GYMWORK_SAMPLE } });
      fireEvent.click(screen.getByRole('button', { name: '解析' }));
      fireEvent.click(await screen.findByRole('button', { name: '下一步' }));
      fireEvent.click(await screen.findByRole('button', { name: '匯入 9 組' }));

      expect(await screen.findByText('匯入時發生錯誤，請稍後再試。')).toBeInTheDocument();
    } finally {
      repo.db.importAliases.hook('creating').unsubscribe(failWrite);
    }

    expect(exportBackup).toHaveBeenCalledTimes(1);
    expect(await repo.sessionsOf(self.id)).toHaveLength(0);
    expect(await repo.list('customExercises')).toHaveLength(0);
    expect(await repo.list('importAliases')).toHaveLength(0);
  });

  it('shows unparsed lines warning and supports manual source selection when header is missing', async () => {
    const { repo } = await setupSolo();

    renderWithApp(<TextImportPage />, { repo, path: '/settings/import-text' });

    const hevyWithoutFooter = [
      '胸日',
      '2026年8月13日星期四20:21',
      '',
      '啞鈴臥推',
      '組 1: 20 kg x 10',
      '組 2: 01:00',
    ].join('\n');

    const textarea = await screen.findByLabelText('貼上分享文字…');
    fireEvent.change(textarea, { target: { value: hevyWithoutFooter } });

    // No auto-detected header -> manual format buttons appear
    expect(screen.getByText('自動偵測不到來源，可手動選擇格式：')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hevy' }));
    expect(screen.getByText('以 Hevy 格式解析：1 個動作、1 組')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '解析' }));
    expect(await screen.findByText('有 1 行看不懂，將略過：')).toBeInTheDocument();
    expect(screen.getByText('組 2: 01:00')).toBeInTheDocument();
  });

  it('renders Gymwork imported SessionPage with date and duration (no fabricated clock time)', async () => {
    const { repo } = await setupSolo();
    const exportBackup = vi.fn().mockResolvedValue('downloaded');

    renderWithApp(
      <Switch>
        <Route path="/settings/import-text">
          <TextImportPage exportBackup={exportBackup} />
        </Route>
        <Route path="/sessions/:id">{(p) => <SessionPage sessionId={p.id} />}</Route>
      </Switch>,
      { repo, path: '/settings/import-text' },
    );

    const textarea = await screen.findByLabelText('貼上分享文字…');
    fireEvent.change(textarea, { target: { value: GYMWORK_SAMPLE } });
    fireEvent.click(screen.getByRole('button', { name: '解析' }));
    fireEvent.click(await screen.findByRole('button', { name: '下一步' }));
    fireEvent.click(await screen.findByRole('button', { name: '匯入 9 組' }));

    expect(await screen.findByText('已下載備份並完成匯入！')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'My 拉' })).toBeInTheDocument();
    expect(screen.getByText(/1 小時 51 分/)).toBeInTheDocument();
    expect(screen.queryByText(/經過/)).not.toBeInTheDocument();
  });
});
