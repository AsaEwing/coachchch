// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { createProgram, newSlot, updateDay } from '../../domain/program-ops';
import { makeTrainee } from '../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';

async function seeded() {
  const repo = newRepo();
  await withSettings(repo);
  const trainee = await repo.save(
    'trainees',
    makeTrainee({
      nickname: '小明',
      manual1RM: [
        { exerciseId: 'bb_back_squat', load: { value: 100, unit: 'kg' }, date: '2026-01-01' },
      ],
    }),
  );
  return { repo, trainee };
}

describe('programs', () => {
  it('creates a program from the trainee page and opens the editor', async () => {
    const { repo, trainee } = await seeded();
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    fireEvent.click(await screen.findByRole('button', { name: '新增計畫' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /從空白開始/ }));
    fireEvent.change(within(dialog).getByLabelText('計畫名稱'), { target: { value: '八週增肌' } });
    fireEvent.change(within(dialog).getByLabelText('週數'), { target: { value: '8' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '建立' }));
    expect(await screen.findByRole('tab', { name: '第 8 週' })).toBeInTheDocument();
    const [program] = await repo.list('programs');
    expect(program).toMatchObject({ name: '八週增肌', traineeId: trainee.id, isTemplate: false });
    expect(program!.weeks[0]!.days).toHaveLength(3);
  });

  it('adds an exercise from the picker, edits slot-level defaults & sets, and previews %1RM', async () => {
    const { repo, trainee } = await seeded();
    const draft = createProgram({ name: 'P', weeks: 1, daysPerWeek: 1, traineeId: trainee.id });
    await repo.save('programs', draft);
    renderWithApp(<App />, { repo, path: `/programs/${draft.id}` });
    fireEvent.click(await screen.findByRole('button', { name: '＋ 加入動作' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: '背蹲' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: /槓鈴背蹲舉/ }));
    expect(await screen.findByRole('heading', { name: '槓鈴背蹲舉' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('次數'), { target: { value: '8-10' } });
    fireEvent.change(screen.getByLabelText('重量方式'), { target: { value: 'pct' } });
    expect(await screen.findByText('≈ 75 kg')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('重量'), { target: { value: '80' } });
    expect(await screen.findByText('≈ 80 kg')).toBeInTheDocument();

    // Toggle RIR/RPE help with beginner tip
    fireEvent.click(screen.getByRole('button', { name: 'RIR / RPE 是什麼？' }));
    expect(screen.getByText('新手建議用 RIR，比較直覺')).toBeInTheDocument();

    // Expand set 1 details and verify inherit rest placeholder after setting slot rest
    fireEvent.change(screen.getByLabelText('休息秒數'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: '第 1 組個別設定' }));
    expect(screen.getByPlaceholderText('沿用 120')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '＋ 新增一組（複製上一組）' }));
    expect(await screen.findByRole('button', { name: '第 2 組個別設定' })).toBeInTheDocument();

    await waitFor(async () => {
      const saved = await repo.get('programs', draft.id);
      const sets = saved!.weeks[0]!.days[0]!.slots[0]!.sets;
      expect(sets).toHaveLength(2);
      expect(sets[1]!.target).toMatchObject({
        reps: { min: 8, max: 10 },
        pct1RM: 80,
        load: null,
        restSec: 120,
      });
    });
  });

  it('applies bulk rest with isolation 60s override across the program', async () => {
    const { repo, trainee } = await seeded();
    const base = createProgram({ name: 'P', weeks: 1, daysPerWeek: 2, traineeId: trainee.id });
    const withSlots = updateDay(base, base.weeks[0]!.days[0]!.id, (d) => ({
      ...d,
      slots: [newSlot(1, 'bb_back_squat'), newSlot(2, 'db_curl')],
    }));
    await repo.save('programs', withSlots);
    renderWithApp(<App />, { repo, path: `/programs/${withSlots.id}` });
    await screen.findByRole('heading', { name: '槓鈴背蹲舉' });

    fireEvent.click(screen.getByRole('button', { name: '統一休息' }));
    const sheet = await screen.findByRole('dialog', { name: '統一設定休息時間' });
    fireEvent.click(within(sheet).getByRole('button', { name: '120s' }));
    expect(within(sheet).getByRole('checkbox', { name: '孤立動作另外用 60 秒' })).toBeChecked();
    fireEvent.click(within(sheet).getByRole('button', { name: '套用到 這一天' }));

    await waitFor(async () => {
      const saved = await repo.get('programs', withSlots.id);
      const [squat, curl] = saved!.weeks[0]!.days[0]!.slots;
      expect(squat!.sets[0]!.target.restSec).toBe(120);
      expect(curl!.sets[0]!.target.restSec).toBe(60);
    });
  });

  it('shows "no 1RM" in templates', async () => {
    const repo = newRepo();
    await withSettings(repo);
    const tpl = createProgram({
      name: '範本',
      weeks: 1,
      daysPerWeek: 1,
      traineeId: null,
      isTemplate: true,
    });
    const withSlot = updateDay(tpl, tpl.weeks[0]!.days[0]!.id, (d) => ({
      ...d,
      slots: [
        {
          ...newSlot(1, 'bb_back_squat'),
          sets: [
            {
              ...newSlot(1, 'x').sets[0]!,
              target: { ...newSlot(1, 'x').sets[0]!.target, pct1RM: 70 },
            },
          ],
        },
      ],
    }));
    await repo.save('programs', withSlot);
    renderWithApp(<App />, { repo, path: '/templates' });
    fireEvent.click(await screen.findByRole('link', { name: /^範本/ }));
    expect(await screen.findByText('尚無 1RM')).toBeInTheDocument();
  });

  it('applies a template to a trainee as an independent copy', async () => {
    const { repo, trainee } = await seeded();
    const tpl = createProgram({
      name: '新手三分化',
      weeks: 2,
      daysPerWeek: 3,
      traineeId: null,
      isTemplate: true,
    });
    await repo.save('programs', tpl);
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    fireEvent.click(await screen.findByRole('button', { name: '從範本建立' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: '複製' }),
    );
    await screen.findByRole('tab', { name: '第 2 週' });
    const programs = await repo.list('programs');
    const copy = programs.find((p) => !p.isTemplate)!;
    expect(copy).toMatchObject({ name: '新手三分化', traineeId: trainee.id });
    expect(copy.weeks[0]!.id).not.toBe(tpl.weeks[0]!.id);
  });
});
