// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: readonly (string | number)[];
}

export interface VersionManifest {
  version: string;
  builtAt?: string;
  commit?: string | null;
}

const SEMVER_RE = /^[vV]?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const DIGITS_RE = /^\d+$/;

/** Parse a SemVer 2.0.0 string (with optional leading `v` and build metadata). */
export function parseSemver(input: string): Semver | null {
  const match = SEMVER_RE.exec(input.trim());
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const preRaw = match[4];
  const prerelease: (string | number)[] = preRaw
    ? preRaw.split('.').map((part) => (DIGITS_RE.test(part) ? Number(part) : part))
    : [];
  return { major, minor, patch, prerelease };
}

/**
 * Compare two SemVer strings according to SemVer 2.0.0 precedence.
 * Returns -1 if a < b, 0 if equal, 1 if a > b, or null if either string is invalid.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;

  for (const [xa, xb] of [
    [pa.major, pb.major],
    [pa.minor, pb.minor],
    [pa.patch, pb.patch],
  ] as const) {
    if (xa !== xb) return xa > xb ? 1 : -1;
  }

  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1;
  if (bPre.length === 0) return -1;

  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i++) {
    const ia = aPre[i];
    const ib = bPre[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    if (ia === ib) continue;
    if (typeof ia === 'number' && typeof ib === 'number') {
      return ia > ib ? 1 : -1;
    }
    if (typeof ia === 'number') return -1;
    if (typeof ib === 'number') return 1;
    return ia > ib ? 1 : -1;
  }
  return 0;
}

/** Returns true strictly when `remoteVersion` is newer than `currentVersion`. */
export function isVersionNewer(currentVersion: string, remoteVersion: string): boolean {
  return compareSemver(remoteVersion, currentVersion) === 1;
}

/** Validate and normalize a `/version.json` payload without throwing. */
export function parseVersionManifest(raw: unknown): VersionManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'string') return null;
  const version = obj.version.trim();
  if (!version || !parseSemver(version)) return null;

  const manifest: VersionManifest = { version };
  if (typeof obj.builtAt === 'string' && obj.builtAt.trim()) {
    manifest.builtAt = obj.builtAt.trim();
  }
  if (typeof obj.commit === 'string' && obj.commit.trim()) {
    manifest.commit = obj.commit.trim().slice(0, 7);
  } else if (obj.commit === null) {
    manifest.commit = null;
  }
  return manifest;
}

/** Format displayed app version for Settings (e.g. `v0.1.0 (370d835)` or `v0.1.0`). */
export function formatDisplayVersion(version: string, commit?: string | null): string {
  const short = typeof commit === 'string' ? commit.trim().slice(0, 7) : '';
  return short ? `v${version} (${short})` : `v${version}`;
}

export interface UpdateDecisionInput {
  currentVersion: string;
  remote: VersionManifest | null;
  hasWaiting: boolean;
  hasInstalling: boolean;
  fetchFailed: boolean;
}

export type UpdateDecision =
  | { kind: 'apply-now'; targetVersion: string | null }
  | { kind: 'wait-for-sw'; targetVersion: string | null }
  | { kind: 'up-to-date'; version: string }
  | { kind: 'error' };

/**
 * Pure decision function for manual "Check for updates":
 * - Only SemVer `version` and SW `waiting`/`installing` states trigger updates;
 *   `builtAt` and `commit` are diagnostic metadata only.
 * - When a waiting/installing SW exists on the same version (e.g. hotfix), `targetVersion` is `null`
 *   so the UI shows the generic "New version found, updating…" text.
 */
export function decideUpdateAction(input: UpdateDecisionInput): UpdateDecision {
  const remoteNewer =
    input.remote !== null && isVersionNewer(input.currentVersion, input.remote.version);
  const targetVersion = remoteNewer ? input.remote!.version : null;

  if (input.hasWaiting) {
    return { kind: 'apply-now', targetVersion };
  }
  if (remoteNewer || input.hasInstalling) {
    return { kind: 'wait-for-sw', targetVersion };
  }
  if (input.fetchFailed || input.remote === null) {
    return { kind: 'error' };
  }
  return { kind: 'up-to-date', version: input.currentVersion };
}
