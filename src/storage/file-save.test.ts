// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveFile, type SaveEnvironment } from './file-save';

const blob = new Blob(['{}'], { type: 'application/json' });
const abort = () => new DOMException('cancelled', 'AbortError');

function env(over: Record<string, unknown> = {}, nav: Record<string, unknown> = {}) {
  // A plain object: the real window's navigator is getter-only and cannot be replaced.
  const fake = { navigator: nav, document, setTimeout: window.setTimeout.bind(window), ...over };
  return { window: fake } as unknown as SaveEnvironment;
}

function stubUrls() {
  const revokeObjectURL = vi.fn();
  Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  return { revokeObjectURL, click };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('saveFile', () => {
  it('uses the file picker when available', async () => {
    const write = vi.fn(async () => undefined);
    const close = vi.fn(async () => undefined);
    const showSaveFilePicker = vi.fn(async () => ({
      createWritable: async () => ({ write, close }),
    }));
    expect(await saveFile(blob, 'a.coachchch', env({ showSaveFilePicker }))).toBe('saved');
    expect(showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: 'a.coachchch' }),
    );
    expect(write).toHaveBeenCalledWith(blob);
    expect(close).toHaveBeenCalled();
  });

  it('reports a cancelled picker', async () => {
    const showSaveFilePicker = vi.fn(async () => {
      throw abort();
    });
    expect(await saveFile(blob, 'a', env({ showSaveFilePicker }))).toBe('cancelled');
  });

  it('falls back to the share sheet when the picker fails', async () => {
    const showSaveFilePicker = vi.fn(async () => {
      throw new Error('blocked');
    });
    const share = vi.fn(async (_data: { files: File[] }) => undefined);
    const canShare = vi.fn(() => true);
    expect(await saveFile(blob, 'a', env({ showSaveFilePicker }, { share, canShare }))).toBe(
      'shared',
    );
    expect(share.mock.calls[0]?.[0].files[0]?.name).toBe('a');
  });

  it('reports a cancelled share', async () => {
    const share = vi.fn(async () => {
      throw abort();
    });
    expect(await saveFile(blob, 'a', env({}, { share, canShare: () => true }))).toBe('cancelled');
  });

  it('downloads as the last resort and revokes the URL later', async () => {
    const { revokeObjectURL, click } = stubUrls();
    vi.useFakeTimers();
    const share = vi.fn(async () => {
      throw new Error('not allowed');
    });
    const untyped = new Blob(['{}']);
    const result = await saveFile(
      untyped,
      'b.coachchch',
      env({ setTimeout }, { share, canShare: () => true }),
    );
    expect(result).toBe('downloaded');
    expect(click).toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('downloads when sharing is unsupported', async () => {
    stubUrls();
    expect(await saveFile(blob, 'c', env({}, { canShare: undefined }))).toBe('downloaded');
  });

  it('defaults to the real window', async () => {
    stubUrls();
    expect(await saveFile(blob, 'd')).toBe('downloaded');
  });
});
