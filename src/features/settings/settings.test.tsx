// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Component tests for settings, iOS install guide, feedback links and backup banner. Fictional data only.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../../App';
import type { FeedbackConfig } from '../../domain/feedback';
import { uuidv7 } from '../../domain/ids';
import { IOS_INSTALL_DISMISSED_KEY } from '../../pwa/platform';
import { resetSwUpdateStore, setSwUpdateHandlers } from '../../pwa/sw-update';
import { renderWithApp, withSettings } from '../../test-utils';
import { DangerZoneSection } from './DangerZoneSection';
import { SettingsPage } from './SettingsPage';
import { UpdateCheckRow } from './UpdateCheckRow';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

const CONFIGURED_FEEDBACK: FeedbackConfig = {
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
    baseUrl: 'https://docs.google.com/forms/d/e/1FAIpQLGeneral/viewform?usp=pp_url',
    entries: {
      appVersion: 'entry.11',
      locale: 'entry.12',
      platform: 'entry.13',
      standalone: 'entry.14',
    },
  },
};

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('SettingsPage', () => {
  it('persists SE-1 through SE-6 changes and updates live language and theme', async () => {
    const storage = memoryStorage();
    const { repo } = renderWithApp(<SettingsPage />, {
      pwaEnv: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', standalone: false, storage },
      persist: () => Promise.resolve('granted'),
    });
    await withSettings(repo);

    expect(await screen.findByRole('heading', { name: '設定' })).toBeInTheDocument();

    // SE-1: display unit & pctRounding
    fireEvent.change(screen.getByLabelText('顯示單位'), { target: { value: 'lb' } });
    fireEvent.change(screen.getByLabelText('%1RM 換算取整'), { target: { value: 'nearest' } });

    // SE-2: 1RM formula & RPE toggle
    fireEvent.change(screen.getByLabelText('1RM 推估公式'), { target: { value: 'brzycki' } });
    fireEvent.click(screen.getByLabelText('有填 RPE 時套用 RPE 修正'));

    // SE-3: backup reminder days & off toggle
    fireEvent.change(screen.getByLabelText('備份提醒天數（1–30 天）'), {
      target: { value: '14' },
    });
    await waitFor(async () => {
      expect((await repo.getSettings()).backupReminderDays).toBe(14);
    });
    fireEvent.click(screen.getByLabelText('開啟逾期備份提醒'));

    // SE-4 / M13 §D: mode switch
    fireEvent.click(screen.getByRole('button', { name: '我自己練' }));

    // SE-5: theme & palette switch
    fireEvent.change(screen.getByLabelText('外觀主題'), { target: { value: 'light' } });
    fireEvent.click(screen.getByRole('button', { name: /朱砂/ }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(document.documentElement.dataset.palette).toBe('shusha');
    });

    // SE-6: default rest seconds & rest alert sound toggle
    fireEvent.change(screen.getByLabelText('預設休息秒數'), { target: { value: '120' } });
    fireEvent.click(screen.getByLabelText('聲音'));

    await waitFor(async () => {
      const saved = await repo.getSettings();
      expect(saved).toMatchObject({
        mode: 'solo',
        displayUnit: 'lb',
        pctRounding: 'nearest',
        e1rmFormula: 'brzycki',
        e1rmUseRpe: false,
        backupReminderDays: null,
        defaultRestSec: 120,
        restAlert: { vibrate: true, sound: false },
      });
    });

    // SE-1: language switch immediately updates UI to English
    fireEvent.change(screen.getByLabelText('介面語言'), { target: { value: 'en' } });
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect((await repo.getSettings()).locale).toBe('en');
  });

  it('creates, edits and deletes custom equipment profiles', async () => {
    const { repo } = renderWithApp(<SettingsPage />);
    await withSettings(repo);

    fireEvent.click(await screen.findByRole('button', { name: /新增器材設定檔/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(screen.getByLabelText('名稱'), { target: { value: '虛構健身房啞鈴' } });
    fireEvent.change(screen.getByLabelText('單位'), { target: { value: 'lb' } });
    fireEvent.change(screen.getByLabelText('最小'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('最大'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('間距'), { target: { value: '5' } });
    fireEvent.click(dialog.querySelector('button[type="submit"]')!);

    expect(await screen.findByText('虛構健身房啞鈴')).toBeInTheDocument();
    expect((await repo.list('equipmentProfiles')).map((p) => p.name)).toEqual(['虛構健身房啞鈴']);

    fireEvent.click(screen.getByRole('button', { name: '刪除 虛構健身房啞鈴' }));
    await waitFor(async () => {
      expect(await repo.list('equipmentProfiles')).toEqual([]);
    });
  });

  it('shows device status and disables feedback when baseUrl is empty, enables link when configured', async () => {
    const { repo, unmount } = renderWithApp(<SettingsPage />, {
      pwaEnv: { userAgent: IPHONE_SAFARI, standalone: false, storage: memoryStorage() },
      persist: () => Promise.resolve('denied'),
    });
    await withSettings(repo);

    expect(await screen.findByText('瀏覽器分頁')).toBeInTheDocument();
    expect(await screen.findByText(/未授權/)).toBeInTheDocument();
    const disabledBtn = screen.getByRole('button', { name: /填寫意見回饋.*尚未開放/ });
    expect(disabledBtn).toBeDisabled();
    unmount();

    const { repo: repo2 } = renderWithApp(<SettingsPage />, {
      pwaEnv: { userAgent: IPHONE_SAFARI, standalone: true, storage: memoryStorage() },
      persist: () => Promise.resolve('granted'),
      feedbackConfig: CONFIGURED_FEEDBACK,
    });
    await withSettings(repo2);

    expect(await screen.findByText('獨立 App 模式（主畫面）')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: '填寫意見回饋' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const url = new URL(link.getAttribute('href')!);
    expect(url.searchParams.get('entry.12')).toBe('zh-TW');
    expect(url.searchParams.get('entry.13')).toBe('iOS');
    expect(url.searchParams.get('entry.14')).toBe('yes');
  });

  it('shows iOS install guide once on iOS Safari, remembers dismissal and reopens from settings', async () => {
    const storage = memoryStorage();
    const { repo } = renderWithApp(<App />, {
      path: '/settings',
      pwaEnv: { userAgent: IPHONE_SAFARI, standalone: false, storage },
    });
    await withSettings(repo);

    expect(await screen.findByRole('heading', { name: '加入主畫面' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '我知道了' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '加入主畫面' })).not.toBeInTheDocument();
    });
    expect(storage.getItem(IOS_INSTALL_DISMISSED_KEY)).toBe('1');

    // Reopen guide dialog from Settings
    fireEvent.click(await screen.findByRole('button', { name: '查看 iOS 加入主畫面說明' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('shows first-backup banner after 3 completed sessions', async () => {
    const { repo } = renderWithApp(<App />, { path: '/settings' });
    await withSettings(repo);
    const traineeId = uuidv7();
    for (let i = 1; i <= 3; i++) {
      await repo.save('sessions', {
        id: uuidv7(),
        traineeId,
        programId: null,
        weekId: null,
        dayId: null,
        date: `2026-12-0${i}`,
        startedAt: null,
        endedAt: null,
        status: 'completed',
        bodyweight: null,
        note: '',
        entries: [],
      });
    }
    expect(await screen.findByText(/資料只存在這台裝置上/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '我知道了' }));
    await waitFor(() => {
      expect(screen.queryByText(/資料只存在這台裝置上/)).not.toBeInTheDocument();
    });
  });
});

describe('DangerZoneSection', () => {
  it('enforces confirmation keyword, aborts on cancelled/failed backup, supports re-download, and wipes on step 2', async () => {
    const exportBackup = vi
      .fn()
      .mockResolvedValueOnce('cancelled')
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValueOnce('downloaded')
      .mockResolvedValueOnce('downloaded');
    const performWipe = vi.fn().mockResolvedValue(undefined);
    const replaceHome = vi.fn();

    const { repo } = renderWithApp(
      <DangerZoneSection
        exportBackup={exportBackup}
        performWipe={performWipe}
        replaceHome={replaceHome}
      />,
    );
    await withSettings(repo);

    fireEvent.click(await screen.findByRole('button', { name: '清除所有資料' }));
    const dialog = await screen.findByRole('alertdialog');
    const step1Btn = within(dialog).getByRole('button', { name: '下載備份並繼續' });
    expect(step1Btn).toBeDisabled();

    // Wrong word keeps confirm disabled
    fireEvent.change(within(dialog).getByLabelText(/請輸入「清除」/), {
      target: { value: '刪除' },
    });
    expect(step1Btn).toBeDisabled();

    // Exact word enables Step 1 button
    fireEvent.change(within(dialog).getByLabelText(/請輸入「清除」/), {
      target: { value: '清除' },
    });
    expect(step1Btn).toBeEnabled();

    // 1. Cancelled backup stays on Step 1 and never wipes
    fireEvent.click(step1Btn);
    expect(await within(dialog).findByText(/備份尚未完成，已取消清除/)).toBeInTheDocument();
    expect(performWipe).not.toHaveBeenCalled();

    // 2. Failed backup stays on Step 1 and never wipes
    fireEvent.click(step1Btn);
    expect(await within(dialog).findByText(/備份匯出失敗，已中止清除/)).toBeInTheDocument();
    expect(performWipe).not.toHaveBeenCalled();

    // 3. Successful backup transitions to Step 2 WITHOUT wiping yet
    fireEvent.click(step1Btn);
    expect(
      await within(dialog).findByRole('heading', { name: '確認備份已儲存' }),
    ).toBeInTheDocument();
    expect(performWipe).not.toHaveBeenCalled();
    expect(replaceHome).not.toHaveBeenCalled();

    // 4. Re-download backup calls exportBackup again without wiping
    fireEvent.click(within(dialog).getByRole('button', { name: '重新下載備份' }));
    await waitFor(() => expect(exportBackup).toHaveBeenCalledTimes(4));
    expect(performWipe).not.toHaveBeenCalled();

    // 5. Final Clear button wipes and hard-reloads to "/"
    fireEvent.click(within(dialog).getByRole('button', { name: '清除資料' }));
    await waitFor(() => {
      expect(performWipe).toHaveBeenCalledTimes(1);
      expect(replaceHome).toHaveBeenCalledTimes(1);
    });
  });

  it('disables clearing and shows offline hint when navigator.onLine is false', async () => {
    const origDesc = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    try {
      const { repo } = renderWithApp(<DangerZoneSection />);
      await withSettings(repo);

      const btn = await screen.findByRole('button', { name: '清除所有資料' });
      expect(btn).toBeDisabled();
      expect(
        screen.getByText('請連上網路後再清除（清除後需要網路才能重新開啟 App）'),
      ).toBeInTheDocument();

      // Going online re-enables the button
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      fireEvent(window, new Event('online'));
      await waitFor(() => expect(btn).toBeEnabled());
    } finally {
      if (origDesc) Object.defineProperty(navigator, 'onLine', origDesc);
      else Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    }
  });
});

describe('UpdateCheckRow', () => {
  it('shows commit short SHA when present, omits when absent, and handles up-to-date / updating / timeout / error', async () => {
    const origFetch = globalThis.fetch;
    try {
      // 1. Up-to-date with commit displayed
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          version: '0.1.0',
          builtAt: '2026-12-06T00:00:00Z',
          commit: '370d835',
        }),
      } as Response);
      setSwUpdateHandlers({
        inspect: vi.fn().mockResolvedValue({
          hasRegistration: true,
          hasWaiting: false,
          hasInstalling: false,
        }),
      });
      const first = renderWithApp(
        <UpdateCheckRow
          sourceCodeUrl="https://github.com/AsaEwing/coachchch"
          appVersion="0.1.0"
          appCommit="370d835"
        />,
      );
      await withSettings(first.repo);
      expect(await screen.findByText('coachchch v0.1.0 (370d835)')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: '檢查更新' }));
      expect(await screen.findByText('目前已是最新版本 v0.1.0')).toBeInTheDocument();

      // 2. Error when fetch fails
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('network'));
      fireEvent.click(screen.getByRole('button', { name: '檢查更新' }));
      expect(await screen.findByText('檢查失敗，請稍後再試')).toBeInTheDocument();

      // 3. Newer version + timeout -> restart required message
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ version: '0.1.1' }),
      } as Response);
      setSwUpdateHandlers({
        inspect: vi.fn().mockResolvedValue({
          hasRegistration: true,
          hasWaiting: false,
          hasInstalling: true,
        }),
        waitForWaiting: vi.fn().mockResolvedValue('timeout'),
      });
      fireEvent.click(screen.getByRole('button', { name: '檢查更新' }));
      expect(await screen.findByText('已下載新版本，請關閉並重新開啟 App')).toBeInTheDocument();

      // 4. Waiting SW + newer version -> shows updating message and calls apply
      const apply = vi.fn().mockResolvedValue(undefined);
      setSwUpdateHandlers({
        apply,
        inspect: vi.fn().mockResolvedValue({
          hasRegistration: true,
          hasWaiting: true,
          hasInstalling: false,
        }),
      });
      fireEvent.click(screen.getByRole('button', { name: '檢查更新' }));
      expect(await screen.findByText('發現新版本 v0.1.1，正在更新…')).toBeInTheDocument();
      expect(apply).toHaveBeenCalledTimes(1);
      first.unmount();

      // 5. Empty commit omits parentheses; same-version waiting SW shows generic updating message
      resetSwUpdateStore();
      const applyHotfix = vi.fn().mockResolvedValue(undefined);
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ version: '0.1.0' }),
      } as Response);
      setSwUpdateHandlers({
        apply: applyHotfix,
        inspect: vi.fn().mockResolvedValue({
          hasRegistration: true,
          hasWaiting: true,
          hasInstalling: false,
        }),
      });
      const second = renderWithApp(
        <UpdateCheckRow
          sourceCodeUrl="https://github.com/AsaEwing/coachchch"
          appVersion="0.1.0"
          appCommit=""
        />,
      );
      await withSettings(second.repo);
      expect(await screen.findByText('coachchch v0.1.0')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '檢查更新' }));
      expect(await screen.findByText('發現新版本，正在更新…')).toBeInTheDocument();
      expect(applyHotfix).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = origFetch;
      resetSwUpdateStore();
    }
  });

  it('disables Check for updates button and shows offline hint when offline', async () => {
    const origDesc = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    try {
      const { repo } = renderWithApp(
        <UpdateCheckRow
          sourceCodeUrl="https://github.com/AsaEwing/coachchch"
          appVersion="0.1.0"
          appCommit="370d835"
        />,
      );
      await withSettings(repo);
      const btn = await screen.findByRole('button', { name: '檢查更新' });
      expect(btn).toBeDisabled();
      expect(screen.getByText('請連上網路後再檢查')).toBeInTheDocument();

      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      fireEvent(window, new Event('online'));
      await waitFor(() => expect(btn).toBeEnabled());
    } finally {
      if (origDesc) Object.defineProperty(navigator, 'onLine', origDesc);
      else Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    }
  });
});
