// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GITHUB_REPORT_LABEL, GITHUB_URL_LIMIT } from '../../domain/exercise-report';
import { uuidv7 } from '../../domain/ids';
import { CUSTOM_PREFIX } from '../../domain/schema/common';
import { makeImportAlias, makeSession, makeTrainee } from '../../domain/test-fixtures';
import { renderWithApp } from '../../test-utils';
import { ExerciseReportPage } from './ExerciseReportPage';

function makeCustomDraft(
  id: string,
  nameZh: string,
  equipment: string[] = ['cable'],
  muscles: string[] = ['lats'],
) {
  return {
    id,
    name: { 'zh-TW': nameZh },
    primaryMuscles: muscles,
    secondaryMuscles: [],
    equipment,
    mechanic: null,
    loadType: 'load' as const,
    defaultEquipmentProfileId: null,
    unilateral: false,
    reportedAt: null,
    deletedAt: null,
  };
}

describe('ExerciseReportPage', () => {
  it('shows empty state when there are no aliases, custom exercises, or unmatched names', async () => {
    renderWithApp(<ExerciseReportPage />);
    expect(
      await screen.findByText(/目前沒有可回報的項目。使用「匯入文字紀錄」後，這裡會出現動作對應。/),
    ).toBeInTheDocument();
  });

  it('supports toggling items (with strikethrough), select all / deselect all, disabling preview at 0, and copying with fallback', async () => {
    const copyText = vi.fn().mockResolvedValue(undefined);
    const openExternal = vi.fn();
    const { repo } = renderWithApp(
      <ExerciseReportPage copyText={copyText} openExternal={openExternal} />,
    );

    const trainee = await repo.save('trainees', makeTrainee({ nickname: '隱私測試學員' }));
    const importedCustomId = `${CUSTOM_PREFIX}${uuidv7()}`;
    const manualCustomId = `${CUSTOM_PREFIX}${uuidv7()}`;
    const deletedCustomId = `${CUSTOM_PREFIX}${uuidv7()}`;

    await repo.saveImport({
      newCustomExercises: [makeCustomDraft(importedCustomId, '坐姿斜下拉划船')],
      session: {
        ...makeSession(trainee.id, '2026-08-13', []),
        createdAt: undefined,
        updatedAt: undefined,
      },
      aliasesToSave: [
        {
          ...makeImportAlias({
            source: 'hevy',
            externalName: '等側划船 (訓練機)',
            exerciseId: 'cable_seated_row',
          }),
          createdAt: undefined,
          updatedAt: undefined,
        },
        {
          ...makeImportAlias({
            source: 'hevy',
            externalName: '坐姿斜下拉划船',
            exerciseId: importedCustomId,
          }),
          createdAt: undefined,
          updatedAt: undefined,
        },
      ],
      customOrigin: 'hevy',
      unmatchedToRecord: [
        { source: 'hevy', name: '坐姿斜下拉划船', outcome: 'custom' },
        { source: 'gymwork', name: '史密斯機分腿蹲', outcome: 'skipped' },
      ],
    });
    // Also add a manually created custom exercise + a deleted custom exercise id lingering in kv origins
    await repo.save(
      'customExercises',
      makeCustomDraft(manualCustomId, '地雷管單臂推', ['barbell'], ['chest']),
    );
    await repo.db.kv.put({
      key: 'customExerciseOrigins',
      value: { [importedCustomId]: 'hevy', [deletedCustomId]: 'gymwork' },
    });

    // Wait for all 3 groups to appear (2 aliases + 2 live custom + 2 unmatched = 6 items)
    expect(await screen.findByText('動作對應（2/2）')).toBeInTheDocument();
    expect(screen.getByText('自訂動作（2/2）')).toBeInTheDocument();
    expect(screen.getByText('比對不到的名稱（2/2）')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '預覽（6 項）' })).toBeEnabled();

    // Custom origin tags: Hevy import vs Manual; deleted custom id ignored
    expect(screen.getByText('Hevy 匯入')).toBeInTheDocument();
    expect(screen.getByText('手動新增')).toBeInTheDocument();
    expect(screen.queryByText('Gymwork 匯入')).not.toBeInTheDocument();

    // Uncheck one item -> strikethrough applied & count drops to 5
    const row = screen.getByRole('checkbox', { name: /史密斯機分腿蹲/ });
    expect(row).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-checked', 'false');
    expect(row.querySelector('.line-through')).toBeInTheDocument();
    expect(screen.getByText('比對不到的名稱（1/2）')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '預覽（5 項）' })).toBeEnabled();

    // Toggle group deselect all / select all
    const groupButtons = screen.getAllByRole('button', { name: /全部取消|全選/ });
    // Uncheck all 3 groups -> preview button disabled with prompt
    fireEvent.click(groupButtons[0]!); // aliases 0/2
    fireEvent.click(groupButtons[1]!); // custom 0/2
    // unmatched currently 1/2 (button says 全選), click twice to select all then deselect all
    fireEvent.click(groupButtons[2]!);
    fireEvent.click(screen.getByRole('button', { name: '全部取消' }));

    const disabledBtn = screen.getByRole('button', { name: '請至少勾選一項' });
    expect(disabledBtn).toBeDisabled();

    // Re-select aliases group (2 items) and open preview
    fireEvent.click(screen.getAllByRole('button', { name: '全選' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: '預覽（2 項）' }));

    expect(
      await screen.findByRole('heading', { name: '預覽與送出', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/長度 \d+ \/ 8000 字元，可以直接開 GitHub Issue。/),
    ).toBeInTheDocument();
    expect(screen.getByText('[動作回報] 2 個對應、0 個自訂動作、0 個未對應')).toBeInTheDocument();

    // Clicking "在 GitHub 回報 ↗" opens prefilled Issue URL without custom UUID or trainee name
    const ghLink = screen.getByRole('link', { name: '在 GitHub 回報 ↗' });
    expect(ghLink).toHaveAttribute('target', '_blank');
    expect(ghLink).toHaveAttribute('rel', 'noopener noreferrer');
    fireEvent.click(ghLink);
    expect(openExternal).toHaveBeenCalledTimes(1);
    const openedUrl = new URL(openExternal.mock.calls[0]![0] as string);
    expect(openedUrl.searchParams.get('labels')).toBe(GITHUB_REPORT_LABEL);
    expect(openedUrl.searchParams.get('body')).not.toContain(importedCustomId);
    expect(openedUrl.searchParams.get('body')).not.toContain('隱私測試學員');

    // Copy text success shows confirmation
    fireEvent.click(screen.getByRole('button', { name: '複製文字' }));
    expect(await screen.findByText('已複製到剪貼簿')).toBeInTheDocument();
    expect(copyText).toHaveBeenCalledTimes(1);

    // Copy failure falls back to selectable textarea with manual copy hint
    copyText.mockRejectedValueOnce(new Error('NotAllowedError'));
    fireEvent.click(screen.getByRole('button', { name: '複製文字' }));
    expect(
      await screen.findByText(/無法自動複製，已為你選取下方內容，請手動複製/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('手動複製文字框')).toBeInTheDocument();
  });

  it('switches to warning banner and copy-and-open-blank-issue CTA when encoded URL exceeds 8000 chars', async () => {
    const copyText = vi.fn().mockResolvedValue(undefined);
    const openExternal = vi.fn();
    const { repo } = renderWithApp(
      <ExerciseReportPage copyText={copyText} openExternal={openExternal} />,
    );

    // Seed enough unmatched CJK exercise names so full encoded URL exceeds GITHUB_URL_LIMIT (8000)
    const many = Array.from({ length: 120 }, (_, i) => ({
      source: 'hevy' as const,
      name: `超長中文測試動作名稱編號_${String(i).padStart(3, '0')}_滑輪機械器材`,
      outcome: 'skipped' as const,
      recordedAt: '2026-08-13T00:00:00Z',
    }));
    await repo.db.kv.put({ key: 'unmatchedImportNames', value: many });

    fireEvent.click(await screen.findByRole('button', { name: '預覽（120 項）' }));

    expect(
      await screen.findByText(new RegExp(`內容太長（\\d+ \\/ ${GITHUB_URL_LIMIT} 字元）`)),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '在 GitHub 回報 ↗' })).not.toBeInTheDocument();

    const blankCta = screen.getByRole('button', { name: '複製並開啟空白 Issue' });
    fireEvent.click(blankCta);
    expect(openExternal).toHaveBeenCalledTimes(1);
    expect(copyText).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('已複製到剪貼簿')).toBeInTheDocument();

    const blankUrl = new URL(openExternal.mock.calls[0]![0] as string);
    expect(blankUrl.pathname).toBe('/AsaEwing/coachchch/issues/new');
    expect(blankUrl.searchParams.get('labels')).toBe(GITHUB_REPORT_LABEL);
    expect(blankUrl.searchParams.get('body')).toBeNull();
  });

  it('calls openExternal synchronously before copyText resolves on iOS Safari and keeps manual fallback if copy fails', async () => {
    const events: string[] = [];
    let settleCopy!: { resolve: () => void; reject: (err: Error) => void };
    const copyText = vi.fn().mockImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          events.push('copy-started');
          settleCopy = { resolve, reject };
        }),
    );
    const openExternal = vi.fn().mockImplementation(() => {
      events.push('open-external');
    });

    const { repo } = renderWithApp(
      <ExerciseReportPage copyText={copyText} openExternal={openExternal} />,
    );
    const many = Array.from({ length: 120 }, (_, i) => ({
      source: 'hevy' as const,
      name: `同步開啟測試動作_${String(i).padStart(3, '0')}_滑輪機械器材`,
      outcome: 'skipped' as const,
      recordedAt: '2026-08-13T00:00:00Z',
    }));
    await repo.db.kv.put({ key: 'unmatchedImportNames', value: many });

    fireEvent.click(await screen.findByRole('button', { name: '預覽（120 項）' }));
    const blankCta = await screen.findByRole('button', { name: '複製並開啟空白 Issue' });

    // 1. Click with an unsettled promise: openExternal MUST fire synchronously before resolve
    fireEvent.click(blankCta);
    expect(openExternal).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['copy-started', 'open-external']);
    expect(screen.queryByText('已複製到剪貼簿')).not.toBeInTheDocument();

    settleCopy.resolve();
    expect(await screen.findByText('已複製到剪貼簿')).toBeInTheDocument();

    // 2. Click again when copy later rejects: openExternal still fires synchronously and fallback textarea appears
    fireEvent.click(blankCta);
    expect(openExternal).toHaveBeenCalledTimes(2);
    settleCopy.reject(new Error('NotAllowedError'));
    expect(
      await screen.findByText(/無法自動複製，已為你選取下方內容，請手動複製/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('手動複製文字框')).toBeInTheDocument();
  });
});
