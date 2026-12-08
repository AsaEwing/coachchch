// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../../App';
import { makeTrainee } from '../../../domain/test-fixtures';
import { newRepo, renderWithApp, withSettings } from '../../../test-utils';

async function seeded(mode: 'coach' | 'solo' = 'coach') {
  const repo = newRepo();
  await withSettings(repo, { mode });
  const trainee = await repo.save('trainees', makeTrainee({ nickname: '虛構阿明' }));
  return { repo, trainee };
}

describe('ProgramWizardPage', () => {
  it('completes the wizard flow with Back navigation and alternative split selection', async () => {
    const { repo, trainee } = await seeded('coach');
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });

    // Entry choice dialog -> Use wizard
    fireEvent.click(await screen.findByRole('button', { name: '新增課表' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /用精靈建立/ }));

    expect(await screen.findByRole('heading', { name: '課表精靈', level: 2 })).toBeInTheDocument();

    // Q1: Goal -> hypertrophy
    fireEvent.click(screen.getByRole('button', { name: /增肌/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Q2: Days -> pick 4 first, advance, then go Back and switch to 3
    fireEvent.click(screen.getByRole('button', { name: '每週 4 天' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(screen.getByRole('heading', { name: '目前的訓練經驗？' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '上一步' }));
    fireEvent.click(screen.getByRole('button', { name: '每週 3 天' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Q3: Experience -> beginner
    fireEvent.click(screen.getByRole('button', { name: /新手/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Q4: Equipment -> dumbbell
    fireEvent.click(screen.getByRole('button', { name: /只有啞鈴/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Q5: Optional duration (defaults to 60 min) -> switch to 45 min (~4 exercises)
    fireEvent.click(screen.getByRole('button', { name: /約 45 分鐘/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Split selection: Beginner 3-day lists all 3 splits; only recommended carries badge
    expect(screen.getByRole('button', { name: /全身 ×3.*推薦/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /上下＋全身/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /推拉腿（PPL）/ })).toBeInTheDocument();
    expect(screen.queryByText('替代選項')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /上下＋全身/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Preview page: disclaimer visible, default 8 weeks, 3 days x 4 exercises
    expect(
      screen.getByText('此為一般性建議，請依個人狀況調整；有傷病請先諮詢專業人士。'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('週數')).toHaveValue('8');
    expect(screen.getByRole('heading', { name: /第 1 天：上肢 A/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /第 2 天：下肢 A/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /第 3 天：全身 A/ })).toBeInTheDocument();

    // Create draft and enter ProgramEditor
    fireEvent.click(screen.getByRole('button', { name: '建立課表草稿' }));
    expect(await screen.findByRole('tab', { name: '第 8 週' })).toBeInTheDocument();

    const [saved] = await repo.list('programs');
    expect(saved).toBeDefined();
    expect(saved!.traineeId).toBe(trainee.id);
    expect(saved!.isTemplate).toBe(false);
    expect(saved!.weeks).toHaveLength(8);
    expect(saved!.weeks[0]!.days).toHaveLength(3);
    expect(saved!.weeks[0]!.days[0]!.slots).toHaveLength(4);
    expect(saved!.weeks[0]!.days[0]!.slots[0]!.sets[0]!.type).toBe('warmup');
  });

  it('works in solo mode and supports optional %1RM toggle for intermediate strength programs', async () => {
    const { repo, trainee } = await seeded('solo');
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}/programs/wizard` });

    expect(await screen.findByRole('heading', { name: '課表精靈', level: 2 })).toBeInTheDocument();

    // Strength -> 3 days -> intermediate -> gym -> default 60 min -> recommended PPL
    fireEvent.click(screen.getByRole('button', { name: /力量/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '每週 3 天' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: /中階/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: /完整健身房/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    // Q5 default 60 min -> directly click Next
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    // Split -> keep recommended PPL
    expect(screen.getByRole('button', { name: /推拉腿（PPL）/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // Preview: %1RM checkbox present and defaults to unchecked (2A)
    const pctToggle = screen.getByRole('checkbox', { name: /力量主項改用 %1RM/ });
    expect(pctToggle).not.toBeChecked();
    fireEvent.click(pctToggle);
    expect(pctToggle).toBeChecked();

    fireEvent.change(screen.getByLabelText('週數'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: '建立課表草稿' }));
    expect(await screen.findByRole('tab', { name: '第 4 週' })).toBeInTheDocument();

    const [saved] = await repo.list('programs');
    expect(saved!.weeks).toHaveLength(4);
    const firstSlotSets = saved!.weeks[0]!.days[0]!.slots[0]!.sets;
    expect(firstSlotSets.filter((s) => s.type === 'warmup')).toHaveLength(2);
    const working = firstSlotSets.filter((s) => s.type === 'working');
    expect(working).toHaveLength(5);
    expect(working.every((s) => s.target.pct1RM === 80 && s.target.rpe === 8)).toBe(true);
  });

  it('creates a template when launched from /templates/wizard', async () => {
    const { repo } = await seeded('coach');
    renderWithApp(<App />, { repo, path: '/templates/wizard' });

    expect(await screen.findByRole('heading', { name: '課表精靈', level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /一般體能/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '每週 2 天' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: /新手/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: /徒手訓練/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    fireEvent.click(screen.getByRole('button', { name: '建立課表草稿' }));
    expect(await screen.findByRole('tab', { name: '第 1 週' })).toBeInTheDocument();

    const [saved] = await repo.list('programs');
    expect(saved!.isTemplate).toBe(true);
    expect(saved!.traineeId).toBeNull();
    expect(saved!.weeks[0]!.days).toHaveLength(2);
  });

  it('recommends 6-day ppl_ab_6 with New badge, expands daily exercises on click, and creates distinct Day 1 vs Day 4 exercises', async () => {
    const { repo, trainee } = await seeded('coach');
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}/programs/wizard` });

    expect(await screen.findByRole('heading', { name: '課表精靈', level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /增肌/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '每週 6 天' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: /中階/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: /完整健身房/ }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));

    // 6-day split recommends ppl_ab_6 with both "新" and "推薦" badges
    const abBtn = screen.getByRole('button', { name: /推／拉／腿 A／B.*新.*推薦/ });
    expect(abBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /胸背／肩臂／腿 ×2.*新/ })).toBeInTheDocument();

    // Clicking the card expands the daily exercise list
    fireEvent.click(abBtn);
    expect(abBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/第 4 天 · 推日 B（肩為主）/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    fireEvent.click(screen.getByRole('button', { name: '建立課表草稿' }));
    expect(await screen.findByRole('tab', { name: '第 8 週' })).toBeInTheDocument();

    const [saved] = await repo.list('programs');
    const days = saved!.weeks[0]!.days;
    expect(days).toHaveLength(6);
    const day1Ex = days[0]!.slots.map((s) => s.exerciseId);
    const day4Ex = days[3]!.slots.map((s) => s.exerciseId);
    expect(day4Ex).not.toEqual(day1Ex);
    expect(day1Ex[0]).toBe('bb_bench_press');
    expect(day4Ex[0]).toBe('bb_overhead_press');
  });
});
