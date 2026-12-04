// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export type SaveOutcome = 'saved' | 'shared' | 'downloaded' | 'cancelled';

interface WritableFileStream {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}
interface SaveFilePickerWindow {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable(): Promise<WritableFileStream> }>;
}

export interface SaveEnvironment {
  window: Window & SaveFilePickerWindow;
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

/**
 * Save a file the best way the platform allows (§6.3): File System Access
 * picker (desktop Chrome/Edge), then the share sheet (iOS → "Save to Files",
 * LINE, mail), then a plain download.
 */
export async function saveFile(
  blob: Blob,
  name: string,
  env: SaveEnvironment = { window },
): Promise<SaveOutcome> {
  const win = env.window;
  // The picker's file type follows the blob and the name: .coachchch, .csv, .ai.md, .png …
  const mime = blob.type || 'application/json';
  const ext = /\.[^.]+$/.exec(name)?.[0] ?? '.coachchch';
  if (win.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'coachchch', accept: { [mime]: [ext] } }],
      });
      const stream = await handle.createWritable();
      await stream.write(blob);
      await stream.close();
      return 'saved';
    } catch (err) {
      if (isAbort(err)) return 'cancelled';
      // Fall through to the next method on other failures.
    }
  }

  const file = new File([blob], name, { type: mime });
  if (win.navigator.canShare?.({ files: [file] })) {
    try {
      await win.navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (isAbort(err)) return 'cancelled';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = win.document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  win.document.body.append(a);
  a.click();
  a.remove();
  win.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
