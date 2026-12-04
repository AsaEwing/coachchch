// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FeedbackConfig } from '../../domain/feedback';
import { uuidv7 } from '../../domain/ids';
import { CUSTOM_PREFIX } from '../../domain/schema/common';
import { renderWithApp, withSettings } from '../../test-utils';
import { ExercisesPage } from './ExercisesPage';

const CONFIGURED: FeedbackConfig = {
  exerciseRequest: {
    baseUrl: 'https://docs.google.com/forms/d/e/1FAIpQLExercise/viewform?usp=pp_url',
    entries: {
      nameZh: 'entry.1',
      nameEn: 'entry.2',
      primaryMuscles: 'entry.3',
      equipment: 'entry.4',
      mechanic: 'entry.5',
      loadType: 'entry.6',
      unilateral: 'entry.7',
      appVersion: 'entry.8',
      locale: 'entry.9',
    },
  },
  generalFeedback: {
    baseUrl: '',
    entries: { appVersion: '', locale: '', platform: '', standalone: '' },
  },
};

describe('ExercisesPage', () => {
  it('shows disabled report buttons and CC0 notice when baseUrl is empty', async () => {
    const { repo } = renderWithApp(<ExercisesPage />);
    await withSettings(repo);
    await repo.save('customExercises', {
      id: `${CUSTOM_PREFIX}${uuidv7()}`,
      name: { 'zh-TW': '地雷管單臂推', en: 'Landmine Single-arm Press' },
      primaryMuscles: ['shoulders'],
      secondaryMuscles: ['triceps'],
      equipment: ['barbell'],
      mechanic: 'compound',
      loadType: 'load',
      defaultEquipmentProfileId: 'builtin:kg_barbell',
      unilateral: true,
      reportedAt: null,
    });

    expect(await screen.findByText('地雷管單臂推')).toBeInTheDocument();
    expect(screen.getByText(/CC0/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /回報自訂動作「地雷管單臂推」給開發者/ }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: /建議新增動作.*尚未開放/ })).toBeDisabled();
  });

  it('builds prefilled new-tab links for custom exercises and bottom suggestion', async () => {
    const { repo } = renderWithApp(<ExercisesPage />, { feedbackConfig: CONFIGURED });
    await withSettings(repo);
    await repo.save('customExercises', {
      id: `${CUSTOM_PREFIX}${uuidv7()}`,
      name: { 'zh-TW': '地雷管單臂推', en: 'Landmine Press' },
      primaryMuscles: ['shoulders'],
      secondaryMuscles: [],
      equipment: ['barbell'],
      mechanic: 'compound',
      loadType: 'load',
      defaultEquipmentProfileId: null,
      unilateral: true,
      reportedAt: null,
    });

    const reportLink = await screen.findByRole('link', {
      name: /回報自訂動作「地雷管單臂推」給開發者/,
    });
    expect(reportLink).toHaveAttribute('target', '_blank');
    expect(reportLink).toHaveAttribute('rel', 'noopener noreferrer');
    const url = new URL(reportLink.getAttribute('href')!);
    expect(url.searchParams.get('entry.1')).toBe('地雷管單臂推');
    expect(url.searchParams.get('entry.2')).toBe('Landmine Press');
    expect(url.searchParams.get('entry.3')).toBe('shoulders');
    expect(url.searchParams.get('entry.4')).toBe('barbell');
    expect(url.searchParams.get('entry.5')).toBe('compound');
    expect(url.searchParams.get('entry.6')).toBe('load');
    expect(url.searchParams.get('entry.7')).toBe('yes');
    expect(url.searchParams.get('entry.9')).toBe('zh-TW');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '哈克深蹲' } });
    const suggestLink = screen.getByRole('link', { name: '建議新增動作' });
    expect(new URL(suggestLink.getAttribute('href')!).searchParams.get('entry.1')).toBe('哈克深蹲');
  });
});
