// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../../test-utils';
import { ExercisePicker } from './ExercisePicker';

describe('ExercisePicker', () => {
  it('searches by Chinese or English name, filters and switches tiers', async () => {
    const onPick = vi.fn();
    renderWithApp(<ExercisePicker open onOpenChange={() => {}} onPick={onPick} />);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('button', { name: /槓鈴背蹲舉/ })).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: '臥推' } });
    expect(within(dialog).getByRole('button', { name: /槓鈴臥推/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /背蹲舉/ })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('器材'), { target: { value: 'dumbbell' } });
    expect(within(dialog).queryByRole('button', { name: /槓鈴臥推/ })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'zercher' } });
    fireEvent.change(within(dialog).getByLabelText('器材'), { target: { value: '' } });
    expect(within(dialog).getByText('找不到符合的動作。')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('radio', { name: '更多動作' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Zercher Squats' }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'zercher_squats' }));
  });

  it('creates a custom exercise and picks it', async () => {
    const onPick = vi.fn();
    const { repo } = renderWithApp(<ExercisePicker open onOpenChange={() => {}} onPick={onPick} />);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: '地雷管推舉' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /新增自訂動作/ }));
    expect(within(dialog).getByLabelText('中文名稱')).toHaveValue('地雷管推舉');
    fireEvent.change(within(dialog).getByLabelText('重量類型'), { target: { value: 'load' } });
    fireEvent.click(within(dialog).getByLabelText(/單側動作/));
    fireEvent.click(
      within(within(dialog).getByRole('group', { name: '主要肌群' })).getByLabelText('肩'),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }));
    await vi.waitFor(() => expect(onPick).toHaveBeenCalled());
    const picked = onPick.mock.calls[0]![0];
    expect(picked).toMatchObject({ custom: true, unilateral: true, primaryMuscles: ['shoulders'] });
    expect(picked.id).toMatch(/^custom:/);
    expect(await repo.get('customExercises', picked.id)).toBeDefined();
  });
});
