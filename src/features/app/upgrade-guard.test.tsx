// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { makeTrainee } from '../../domain/test-fixtures';
import {
  markSwUpdateAvailable,
  resetSwUpdateStore,
  setSwUpdateHandlers,
} from '../../pwa/sw-update';
import { SwUpdateBanner } from '../../pwa/SwUpdateBanner';
import { SCHEMA_VERSION_KEY } from '../../storage';
import { renderWithApp, withSettings } from '../../test-utils';
import { DbGuard } from './DbGuard';

afterEach(() => {
  resetSwUpdateStore();
});

describe('Solo onboarding stale URL & self-repair', () => {
  it('re-onboarding in solo mode from a stale /trainees/<old-id> URL lands on Today without not-found error', async () => {
    const staleId = '01a245bb-c42a-7000-8681-db70c6d99480';
    const { repo } = renderWithApp(<App />, { path: `/trainees/${staleId}` });

    fireEvent.change(await screen.findByLabelText('怎麼稱呼你'), { target: { value: '重設小明' } });
    fireEvent.click(screen.getByRole('button', { name: '開始使用' }));

    expect(await screen.findByRole('heading', { name: '今天', level: 2 })).toBeInTheDocument();
    expect(screen.queryByText('找不到這位學生。')).not.toBeInTheDocument();
    const list = await repo.list('trainees');
    expect(list).toHaveLength(1);
    expect(list[0]!.nickname).toBe('重設小明');
  });

  it('redirects a solo user on a stale trainee UUID to their existing live profile', async () => {
    const staleId = '01a245bb-c42a-7000-8681-db70c6d99480';
    const { repo } = renderWithApp(<App />, { path: `/trainees/${staleId}` });
    const real = await repo.save('trainees', makeTrainee({ nickname: '真實自己' }));
    await withSettings(repo, { mode: 'solo', ownerName: '真實自己' });

    expect(await screen.findByRole('heading', { name: '真實自己', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '編輯' })).toHaveAttribute(
      'href',
      `/trainees/${real.id}/edit`,
    );
  });

  it('shows self-repair form when a solo user has zero live trainees and recreates profile', async () => {
    const staleId = '01a245bb-c42a-7000-8681-db70c6d99480';
    const { repo } = renderWithApp(<App />, { path: `/trainees/${staleId}` });
    await withSettings(repo, { mode: 'solo', ownerName: '修復阿明' });

    expect(await screen.findByRole('heading', { name: '建立你的個人檔案' })).toBeInTheDocument();
    expect(screen.getByLabelText('你的暱稱')).toHaveValue('修復阿明');
    fireEvent.click(screen.getByRole('button', { name: '建立並開始' }));

    expect(await screen.findByRole('heading', { name: '修復阿明', level: 2 })).toBeInTheDocument();
    expect((await repo.list('trainees')).map((t) => t.nickname)).toEqual(['修復阿明']);
  });
});

describe('DbGuard & SwUpdateBanner', () => {
  it('shows "please update app" when on-disk schemaVersion is higher than supported', async () => {
    const reload = vi.fn();
    const { repo } = renderWithApp(
      <DbGuard reload={reload}>
        <p>app-content</p>
      </DbGuard>,
    );
    expect(await screen.findByText('app-content')).toBeInTheDocument();
    await repo.db.kv.put({ key: SCHEMA_VERSION_KEY, value: 99 });

    expect(await screen.findByRole('heading', { name: '請更新 App' })).toBeInTheDocument();
    expect(screen.queryByText('app-content')).not.toBeInTheDocument();
    expect((await repo.db.kv.get(SCHEMA_VERSION_KEY))?.value).toBe(99);

    fireEvent.click(screen.getByRole('button', { name: '更新並重新載入' }));
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it('shows blocked screen when IndexedDB upgrade is blocked by another tab', async () => {
    const reload = vi.fn();
    const { repo } = renderWithApp(
      <DbGuard reload={reload}>
        <p>app-content</p>
      </DbGuard>,
    );
    expect(await screen.findByText('app-content')).toBeInTheDocument();

    act(() => {
      repo.db.on('blocked').fire({} as Event);
    });

    expect(
      await screen.findByRole('heading', { name: '請關閉其他 coachchch 分頁' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('auto-reloads on versionchange on safe read-only views, but shows manual banner on edit routes', async () => {
    const reloadSafe = vi.fn();
    const safe = renderWithApp(
      <DbGuard reload={reloadSafe}>
        <p>safe-view</p>
      </DbGuard>,
      { path: '/trainees/01900000-0000-7000-8000-000000000001/analysis' },
    );
    expect(await screen.findByText('safe-view')).toBeInTheDocument();
    act(() => {
      safe.repo.db
        .on('versionchange')
        .fire({ oldVersion: 10, newVersion: 20 } as IDBVersionChangeEvent);
    });
    expect(reloadSafe).toHaveBeenCalledTimes(1);
    safe.unmount();

    const reloadSession = vi.fn();
    const session = renderWithApp(
      <DbGuard reload={reloadSession}>
        <p>active-session</p>
      </DbGuard>,
      { path: '/sessions/01900000-0000-7000-8000-000000000001' },
    );
    expect(await screen.findByText('active-session')).toBeInTheDocument();
    act(() => {
      session.repo.db
        .on('versionchange')
        .fire({ oldVersion: 10, newVersion: 20 } as IDBVersionChangeEvent);
    });
    expect(reloadSession).not.toHaveBeenCalled();
    expect(await screen.findByText(/其他分頁已更新資料庫/)).toBeInTheDocument();
    expect(screen.getByText('active-session')).toBeInTheDocument();
    session.unmount();
  });

  it('shows SW update button outside sessions and non-intrusive notice inside /sessions/:id', async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    setSwUpdateHandlers({ apply });
    markSwUpdateAvailable();

    const outside = renderWithApp(<SwUpdateBanner />, { path: '/settings' });
    fireEvent.click(await screen.findByRole('button', { name: '立即更新' }));
    expect(apply).toHaveBeenCalledTimes(1);
    outside.unmount();

    resetSwUpdateStore();
    markSwUpdateAvailable();
    renderWithApp(<SwUpdateBanner />, {
      path: '/sessions/01900000-0000-7000-8000-000000000001',
    });
    expect(await screen.findByText(/請於結束訓練後再更新/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
  });

  it('closes IndexedDB on cross-tab wipe-start and redirects to / on wipe-complete', async () => {
    const listeners: ((ev: MessageEvent) => void)[] = [];
    const origBC = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = class {
      addEventListener(_t: string, fn: (ev: MessageEvent) => void) {
        listeners.push(fn);
      }
      removeEventListener() {}
      postMessage() {}
      close() {}
    } as unknown as typeof BroadcastChannel;

    try {
      const replaceHome = vi.fn();
      const { repo } = renderWithApp(
        <DbGuard replaceHome={replaceHome}>
          <p>sibling-tab</p>
        </DbGuard>,
      );
      expect(await screen.findByText('sibling-tab')).toBeInTheDocument();
      const closeSpy = vi.spyOn(repo.db, 'close');

      act(() => {
        for (const fn of listeners) {
          fn({ data: { type: 'wipe-start', source: 'other-tab' } } as MessageEvent);
        }
      });
      expect(closeSpy).toHaveBeenCalledWith({ disableAutoOpen: true });
      expect(replaceHome).not.toHaveBeenCalled();

      act(() => {
        for (const fn of listeners) {
          fn({ data: { type: 'wipe-complete', source: 'other-tab' } } as MessageEvent);
        }
      });
      expect(replaceHome).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.BroadcastChannel = origBC;
    }
  });

  it('renders the Source Code link only once on the Settings page (inside card, not footer)', async () => {
    const { repo } = renderWithApp(<App />, { path: '/settings' });
    await withSettings(repo);
    expect(
      await screen.findByRole('heading', { name: '設定', level: 2 }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '原始碼' })).toHaveLength(1);
  });

  it('shows a visible loading state and stalled recovery button instead of a blank screen when DB open hangs', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const lifecycle = await import('../../storage');
    const spy = vi
      .spyOn(lifecycle, 'checkAndStampSchemaVersion')
      .mockReturnValue(new Promise(() => {}));
    try {
      renderWithApp(
        <DbGuard reload={reload}>
          <p>app-content</p>
        </DbGuard>,
      );
      expect(screen.getByRole('status')).toHaveTextContent('正在載入資料…');
      expect(screen.queryByRole('button', { name: '重新整理' })).not.toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(2600);
      });
      expect(screen.getByRole('alert')).toHaveTextContent('載入時間比平常久');
      fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      vi.useRealTimers();
    }
  });
});

describe('ErrorBoundary', () => {
  it('renders general and chunk error fallback screens with working Reload and Go Home actions', async () => {
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { ErrorBoundary } = await import('./ErrorBoundary');
    function Boom({ message }: { message: string }): never {
      throw new Error(message);
    }
    try {
      const onReload = vi.fn();
      const onGoHome = vi.fn();
      const general = renderWithApp(
        <ErrorBoundary onReload={onReload} onGoHome={onGoHome}>
          <Boom message="unexpected crash" />
        </ErrorBoundary>,
      );
      expect(screen.getByRole('heading', { name: '畫面載入發生問題' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
      fireEvent.click(screen.getByRole('button', { name: '回到首頁' }));
      expect(onReload).toHaveBeenCalledTimes(1);
      expect(onGoHome).toHaveBeenCalledTimes(1);
      general.unmount();

      renderWithApp(
        <ErrorBoundary onReload={onReload} onGoHome={onGoHome}>
          <Boom message="Failed to fetch dynamically imported module: /assets/Settings-old.js" />
        </ErrorBoundary>,
      );
      expect(screen.getByRole('heading', { name: 'App 已更新，需要重新整理' })).toBeInTheDocument();
    } finally {
      consoleErr.mockRestore();
    }
  });
});
