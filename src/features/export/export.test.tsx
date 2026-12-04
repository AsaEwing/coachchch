// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { createProgram, linkWithNext, newSlot, updateDay } from '../../domain/program-ops';
import { makeSession, makeSet, makeTrainee } from '../../domain/test-fixtures';
import * as fileSave from '../../storage/file-save';
import { newRepo, renderWithApp, withSettings } from '../../test-utils';
import { PrintSchedule } from './PrintSchedule';

afterEach(() => vi.restoreAllMocks());

async function seeded() {
  const repo = newRepo();
  await withSettings(repo);
  const trainee = await repo.save('trainees', makeTrainee({ nickname: '小明' }));
  const base = createProgram({ name: '入門', weeks: 1, daysPerWeek: 2, traineeId: trainee.id });
  const program = await repo.save(
    'programs',
    updateDay(base, base.weeks[0]!.days[1]!.id, (d) => ({
      ...d,
      name: '上肢',
      slots: [newSlot(1, 'bb_bench_press')],
    })),
  );
  await repo.save(
    'sessions',
    makeSession(trainee.id, '2026-11-02', [
      makeSet({ actual: { reps: 5, load: { value: 100, unit: 'kg' }, rpe: 8 } }),
    ]),
  );
  return { repo, trainee, program };
}

const blobText = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(blob);
  });

async function openExportMenu() {
  const trigger = await screen.findByRole('button', { name: '匯出 ▾' });
  fireEvent.pointerDown(trigger, { button: 0, pointerType: 'mouse' });
  return screen.findByRole('menu');
}

describe('exports', () => {
  it('saves the training log as CSV from the trainee page', async () => {
    const { repo, trainee } = await seeded();
    const save = vi.spyOn(fileSave, 'saveFile').mockResolvedValue('downloaded');
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    await screen.findByText('2026年11月2日');
    fireEvent.click(
      within(await openExportMenu()).getByRole('menuitem', { name: '訓練紀錄（CSV）' }),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [blob, name] = save.mock.calls[0]!;
    expect(name).toMatch(/^coachchch_小明_\d{4}-\d{2}-\d{2}\.csv$/);
    expect(blob.type).toBe('text/csv');
    const text = await blobText(blob);
    expect(text).toContain('2026-11-02,小明,,,,bb_back_squat,槓鈴背蹲舉,Barbell Squat,1,working');
    expect(await screen.findByRole('status')).toHaveTextContent(`已匯出 ${name}`);
  });

  it('copies the AI prompt with the training log', async () => {
    const { repo, trainee } = await seeded();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    await screen.findByText('2026年11月2日');
    fireEvent.click(
      within(await openExportMenu()).getByRole('menuitem', { name: '複製 AI 分析提示詞' }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls[0]![0] as string;
    expect(text).toMatch(/^以下是一位學員的重量訓練紀錄/);
    expect(text).toContain('format: coachchch-ai-export');
    expect(text).toContain('## 2026-11-02（自由訓練）');
    expect(await screen.findByRole('status')).toHaveTextContent('已複製');
  });

  it('reports when the clipboard is not available', async () => {
    const { repo, trainee } = await seeded();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    fireEvent.click(
      within(await openExportMenu()).getByRole('menuitem', { name: '複製 AI 分析提示詞' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('無法寫入剪貼簿');
  });

  it('exports a plain trainee file by default', async () => {
    const { repo, trainee } = await seeded();
    const save = vi.spyOn(fileSave, 'saveFile').mockResolvedValue('downloaded');
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    fireEvent.click(
      within(await openExportMenu()).getByRole('menuitem', { name: '學生交換檔（.coachchch）' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText('密碼（至少 8 個字）')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '匯出' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const project = JSON.parse(await blobText(save.mock.calls[0]![0]));
    expect(project).toMatchObject({ format: 'coachchch', scope: 'trainee' });
    expect(project.trainees).toHaveLength(1);
  });

  it('encrypts the trainee file only with a confirmed password of 8+ characters (§6.6)', async () => {
    const { repo, trainee } = await seeded();
    const save = vi.spyOn(fileSave, 'saveFile').mockResolvedValue('downloaded');
    renderWithApp(<App />, { repo, path: `/trainees/${trainee.id}` });
    fireEvent.click(
      within(await openExportMenu()).getByRole('menuitem', { name: '學生交換檔（.coachchch）' }),
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: '以密碼加密' }));
    expect(within(dialog).getByText(/忘記密碼就無法還原/)).toBeInTheDocument();
    const [first, second] = [
      within(dialog).getByLabelText('密碼（至少 8 個字）'),
      within(dialog).getByLabelText('再輸入一次密碼'),
    ];
    fireEvent.change(first, { target: { value: 'short' } });
    fireEvent.change(second, { target: { value: 'short' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '匯出' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('密碼至少要 8 個字');

    fireEvent.change(first, { target: { value: 'long enough' } });
    fireEvent.change(second, { target: { value: 'long enuogh' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '匯出' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('兩次輸入的密碼不一樣');
    expect(save).not.toHaveBeenCalled();

    fireEvent.change(second, { target: { value: 'long enough' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '匯出' }));
    await waitFor(() => expect(save).toHaveBeenCalled(), { timeout: 5000 });
    const [blob, name] = save.mock.calls[0]!;
    expect(name).toMatch(/^coachchch_小明_.*\.coachchch$/);
    expect(JSON.parse(await blobText(blob))).toMatchObject({ format: 'coachchch-encrypted' });
  });

  it('prints only the chosen day with separate meta spans, RPE / RIR header and aligned superset borders', async () => {
    const { repo, program } = await seeded();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const day2 = program.weeks[0]!.days[1]!;
    const squat = newSlot(2, 'bb_back_squat');
    const row = newSlot(3, 'bb_bench_press');
    await repo.save(
      'programs',
      updateDay(program, day2.id, (d) => ({
        ...d,
        slots: [d.slots[0]!, ...linkWithNext([squat, row], squat.id)],
      })),
    );
    const { container } = renderWithApp(
      <PrintSchedule
        programId={program.id}
        scope={{ kind: 'day', dayId: day2.id }}
        autoPrint={false}
      />,
      { repo },
    );
    expect(await screen.findByRole('heading', { name: 'W1D2 上肢' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'W1D1' })).not.toBeInTheDocument();
    expect(screen.getAllByText('槓鈴臥推').length).toBeGreaterThan(0);
    // Meta items are separate non-wrapping spans so labels never break mid-word.
    expect(screen.getByText('學生：小明')).toHaveClass('whitespace-nowrap');
    expect(screen.getByText('教練：測試教練')).toHaveClass('whitespace-nowrap');
    // Effort column covers RPE / RIR via i18n, and all headers avoid mid-word breaks.
    const headers = screen.getAllByRole('columnheader');
    expect(headers[4]).toHaveTextContent('RPE / RIR');
    for (const th of headers) expect(th).toHaveClass('whitespace-nowrap');
    // Table is wrapped in a screen-only horizontal scroll container.
    const table = screen.getByRole('table');
    expect(table.parentElement).toHaveClass('overflow-x-auto', 'print:overflow-visible');
    // Every tbody (and thead) reserves the same left border width so superset bars do not shift #.
    expect(container.querySelector('thead')).toHaveClass('border-l-4', 'border-l-transparent');
    const bodies = [...container.querySelectorAll('tbody.print-row')];
    expect(bodies).toHaveLength(3);
    expect(bodies[0]).toHaveClass('border-l-4', 'border-l-transparent');
    expect(bodies[1]).toHaveClass('border-l-4', 'border-l-sky-600');
    expect(bodies[2]).toHaveClass('border-l-4', 'border-l-sky-600');
    fireEvent.click(screen.getByRole('button', { name: '列印' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('opens the print page from the program editor with the chosen range and hides the coach sidebar', async () => {
    const { repo, program } = await seeded();
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const { container } = renderWithApp(<App />, { repo, path: `/programs/${program.id}` });
    const more = await screen.findByRole('button', { name: '更多操作' });
    expect(container.querySelector('aside')).toBeInTheDocument();
    fireEvent.pointerDown(more, { button: 0, pointerType: 'mouse' });
    fireEvent.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', { name: '列印／存成 PDF' }),
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('範圍'), { target: { value: 'week' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '匯出' }));
    expect(await screen.findByRole('heading', { name: 'W1D1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'W1D2 上肢' })).toBeInTheDocument();
    expect(container.querySelector('aside')).not.toBeInTheDocument();
  });

  it('auto-prints once the trainee is loaded, and never for a missing day', async () => {
    const { repo, program } = await seeded();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const print = vi.spyOn(window, 'print').mockImplementation(() => {});
      const view = renderWithApp(
        <PrintSchedule programId={program.id} scope={{ kind: 'program' }} />,
        { repo },
      );
      expect(await screen.findByText(/學生：小明/)).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(400);
      expect(print).toHaveBeenCalledTimes(1);
      view.unmount();

      print.mockClear();
      renderWithApp(
        <PrintSchedule programId={program.id} scope={{ kind: 'day', dayId: 'gone' }} />,
        { repo },
      );
      expect(await screen.findByText(/找不到要列印的訓練週或訓練日/)).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(400);
      expect(print).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts image export on a range that exists', async () => {
    const repo = newRepo();
    await withSettings(repo);
    const program = await repo.save(
      'programs',
      createProgram({ name: '空', weeks: 1, daysPerWeek: 0, traineeId: null, isTemplate: true }),
    );
    renderWithApp(<App />, { repo, path: `/programs/${program.id}` });
    const more = await screen.findByRole('button', { name: '更多操作' });
    fireEvent.pointerDown(more, { button: 0, pointerType: 'mouse' });
    fireEvent.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', { name: '存成圖片（PNG）' }),
    );
    const dialog = await screen.findByRole('dialog');
    const select = within(dialog).getByLabelText('範圍');
    expect(select).toHaveValue('week');
    expect(within(select).getAllByRole('option')).toHaveLength(1);
    // Enabled once the schedule context has loaded.
    await waitFor(() => expect(within(dialog).getByRole('button', { name: '匯出' })).toBeEnabled());
  });
});
