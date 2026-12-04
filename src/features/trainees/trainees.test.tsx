// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { uuidv7 } from '../../domain/ids';
import { createProgram } from '../../domain/program-ops';
import { makeTrainee } from '../../domain/test-fixtures';
import { formatDate } from '../../i18n';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';
import { downloadBackup } from '../app/backup';
import { todayLocal } from './draft';

vi.mock('../app/backup', () => ({ downloadBackup: vi.fn() }));
const backup = vi.mocked(downloadBackup);

beforeEach(() => backup.mockReset());

async function coachRepo() {
  const repo = newRepo();
  await withSettings(repo);
  return repo;
}

describe('trainee management', () => {
  it('adds a trainee and records bodyweight as today’s body metric', async () => {
    const repo = await coachRepo();
    renderWithApp(<App />, { repo, path: '/trainees/new' });
    fireEvent.change(await screen.findByLabelText('暱稱'), { target: { value: ' 阿凱 ' } });
    fireEvent.change(screen.getByLabelText('出生年'), { target: { value: '1990' } });
    fireEvent.change(screen.getByLabelText('身高（cm）'), { target: { value: '175' } });
    fireEvent.change(screen.getByLabelText('體重', { selector: 'input' }), {
      target: { value: '72.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: '儲存' }));
    expect(await screen.findByRole('heading', { name: '阿凱' })).toBeInTheDocument();
    const [saved] = await repo.list('trainees');
    expect(saved).toMatchObject({ nickname: '阿凱', birthYear: 1990, heightCm: 175 });
    expect(saved!.bodyMetrics).toEqual([
      { date: todayLocal(), bodyweight: { value: 72.5, unit: 'kg' } },
    ]);
    expect(screen.getByText(`72.5 kg（${formatDate(todayLocal(), 'zh-TW')}）`)).toBeInTheDocument();
  });

  it('lists trainees with search and archived toggle', async () => {
    const repo = await coachRepo();
    await repo.save('trainees', makeTrainee({ nickname: '小明' }));
    await repo.save('trainees', makeTrainee({ nickname: '阿華', archived: true }));
    const p = await repo.save('trainees', makeTrainee({ nickname: '小美' }));
    await repo.save(
      'programs',
      createProgram({ name: 'P', weeks: 2, daysPerWeek: 2, traineeId: p.id }),
    );
    renderWithApp(<App />, { repo });
    expect(await screen.findByText('小明')).toBeInTheDocument();
    expect(await screen.findByText('W1D1')).toBeInTheDocument();
    expect(screen.queryByText('阿華')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/顯示已封存的學生/));
    expect(screen.getByText('阿華')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: '搜尋學生' }), {
      target: { value: '小美' },
    });
    expect(screen.queryByText('小明')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: '搜尋學生' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getByText('找不到符合的學生。')).toBeInTheDocument();
  });

  it('archives and unarchives a trainee', async () => {
    const repo = await coachRepo();
    const t = await repo.save('trainees', makeTrainee({ nickname: '小明' }));
    renderWithApp(<App />, { repo, path: `/trainees/${t.id}` });
    fireEvent.click(await screen.findByRole('button', { name: '封存' }));
    await screen.findByRole('button', { name: '取消封存' });
    expect((await repo.get('trainees', t.id))?.archived).toBe(true);
  });

  it('downloads a backup before deleting a trainee with their programs', async () => {
    backup.mockResolvedValue('downloaded');
    const repo = await coachRepo();
    const t = await repo.save('trainees', makeTrainee({ nickname: '小明' }));
    const program = await repo.save(
      'programs',
      createProgram({ name: 'P', weeks: 1, daysPerWeek: 1, traineeId: t.id }),
    );
    const { location } = renderWithApp(<App />, { repo, path: `/trainees/${t.id}` });
    fireEvent.click(await screen.findByRole('button', { name: '刪除學生' }));
    const confirm = await screen.findByRole('button', { name: '下載備份並刪除' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('輸入學生暱稱以確認'), { target: { value: '小明' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(location.history?.at(-1)).toBe('/'));
    expect(backup).toHaveBeenCalledOnce();
    expect(await repo.get('trainees', t.id)).toBeUndefined();
    expect(await repo.get('programs', program.id)).toBeUndefined();
    expect((await repo.db.trainees.get(t.id))?.deletedAt).toBeTruthy();
  });

  it('keeps the trainee when the backup is cancelled', async () => {
    backup.mockResolvedValue('cancelled');
    const repo = await coachRepo();
    const t = await repo.save('trainees', makeTrainee({ id: uuidv7(), nickname: '小明' }));
    renderWithApp(<App />, { repo, path: `/trainees/${t.id}` });
    fireEvent.click(await screen.findByRole('button', { name: '刪除學生' }));
    fireEvent.change(await screen.findByLabelText('輸入學生暱稱以確認'), {
      target: { value: '小明' },
    });
    fireEvent.click(screen.getByRole('button', { name: '下載備份並刪除' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('備份沒有完成');
    expect(await repo.get('trainees', t.id)).toBeDefined();
  });
});
