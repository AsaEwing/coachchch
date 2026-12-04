// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App, { SOURCE_CODE_URL } from './App';
import { renderWithApp, withSettings } from './test-utils';

describe('App', () => {
  it('asks for a mode on first launch, then shows the trainee list in coach mode', async () => {
    const { repo } = renderWithApp(<App />);
    expect(await screen.findByRole('heading', { name: /歡迎使用 coachchch/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/你的名字/), { target: { value: '測試教練' } });
    fireEvent.click(screen.getByRole('button', { name: '開始使用' }));
    expect(await screen.findByRole('heading', { name: '學生清單' })).toBeInTheDocument();
    expect(await repo.getSettings()).toMatchObject({ mode: 'coach', ownerName: '測試教練' });
    const link = screen.getByRole('link', { name: '原始碼' });
    expect(link).toHaveAttribute('href', SOURCE_CODE_URL);
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('solo mode needs a nickname and opens your own page', async () => {
    const { repo } = renderWithApp(<App />);
    fireEvent.click(await screen.findByLabelText(/無教練模式/));
    const start = screen.getByRole('button', { name: '開始使用' });
    expect(start).toBeDisabled();
    fireEvent.change(screen.getByLabelText('你的暱稱'), { target: { value: '小芳' } });
    fireEvent.click(start);
    expect(await screen.findByRole('heading', { name: '小芳' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '學生' })).not.toBeInTheDocument();
    expect((await repo.list('trainees')).map((t) => t.nickname)).toEqual(['小芳']);
  });

  it('skips onboarding once a mode is stored', async () => {
    const { repo } = renderWithApp(<App />);
    await withSettings(repo);
    expect(await screen.findByRole('heading', { name: '學生清單' })).toBeInTheDocument();
    expect(screen.getByText('還沒有學生，先新增一位吧。')).toBeInTheDocument();
  });
});
