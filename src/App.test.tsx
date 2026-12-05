// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App, { SOURCE_CODE_URL } from './App';
import { renderWithApp, withSettings } from './test-utils';

describe('App', () => {
  it('asks for mode on first launch, switches language live, and opens trainee list in coach mode', async () => {
    const { repo } = renderWithApp(<App />);
    expect(await screen.findByRole('heading', { name: '開始之前' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /我是教練/ }));
    fireEvent.change(screen.getByLabelText(/教練名稱/), { target: { value: '測試教練' } });
    fireEvent.click(screen.getByRole('button', { name: '開始使用' }));
    expect(await screen.findByRole('heading', { name: '學生清單' })).toBeInTheDocument();
    expect(await repo.getSettings()).toMatchObject({ mode: 'coach', ownerName: '測試教練' });
    const link = screen.getByRole('link', { name: '原始碼' });
    expect(link).toHaveAttribute('href', SOURCE_CODE_URL);
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('defaults to solo mode with prefilled name and opens the Today home page with bottom nav', async () => {
    const { repo } = renderWithApp(<App />);
    expect(await screen.findByRole('heading', { name: '開始之前' })).toBeInTheDocument();
    const nameInput = screen.getByLabelText('怎麼稱呼你');
    expect(nameInput).toHaveValue('我');
    fireEvent.change(nameInput, { target: { value: '' } });
    const start = screen.getByRole('button', { name: '開始使用' });
    expect(start).toBeDisabled();
    fireEvent.change(nameInput, { target: { value: '小芳' } });
    fireEvent.click(start);
    expect(await screen.findByRole('heading', { name: '今天', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '課表' })).toBeInTheDocument();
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
