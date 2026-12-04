// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  exportProject,
  fileName,
  markExported,
  saveFile,
  serialize,
  type Repository,
  type SaveEnvironment,
  type SaveOutcome,
} from '../../storage';

/**
 * Save a full project backup before a destructive operation (§12 data safety).
 * Returns the outcome; callers must abort when it is 'cancelled'.
 */
export async function downloadBackup(
  repo: Repository,
  env?: SaveEnvironment,
): Promise<SaveOutcome> {
  const now = new Date();
  const project = await exportProject(repo, { appVersion: __APP_VERSION__ }, now);
  const blob = new Blob([serialize(project)], { type: 'application/json' });
  const outcome = await saveFile(blob, fileName(project), env);
  if (outcome !== 'cancelled') await markExported(repo.db, now);
  return outcome;
}
