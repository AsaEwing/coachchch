// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  compareSemver,
  decideUpdateAction,
  formatDisplayVersion,
  isVersionNewer,
  parseSemver,
  parseVersionManifest,
} from './version';

describe('src/pwa/version', () => {
  it('parses SemVer strings with optional v prefix, prerelease, and build metadata', () => {
    expect(parseSemver('0.1.0')).toEqual({ major: 0, minor: 1, patch: 0, prerelease: [] });
    expect(parseSemver(' v1.2.3-rc.1+build.42 ')).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: ['rc', 1],
    });
    expect(parseSemver('not-a-version')).toBeNull();
    expect(parseSemver('1.2')).toBeNull();
  });

  it('compares SemVer versions accurately including prerelease precedence', () => {
    expect(compareSemver('0.1.0', '0.1.0')).toBe(0);
    expect(compareSemver('0.1.1', '0.1.0')).toBe(1);
    expect(compareSemver('0.1.0', '0.2.0')).toBe(-1);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0-alpha.1')).toBe(1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.2')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.10', '1.0.0-alpha.2')).toBe(1);
    expect(compareSemver('1.0.0-1', '1.0.0-alpha')).toBe(-1);
    expect(compareSemver('1.0.0-alpha', '1.0.0-1')).toBe(1);
    expect(compareSemver('1.0.0-alpha', '1.0.0-beta')).toBe(-1);
    expect(compareSemver('1.0.0-beta', '1.0.0-alpha')).toBe(1);
    expect(compareSemver('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha')).toBe(1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.1')).toBe(0);
    expect(compareSemver('invalid', '0.1.0')).toBeNull();
    expect(compareSemver('0.1.0', 'invalid')).toBeNull();

    expect(isVersionNewer('0.1.0', '0.1.1')).toBe(true);
    expect(isVersionNewer('0.1.0', '0.1.0')).toBe(false);
    expect(isVersionNewer('0.2.0', '0.1.9')).toBe(false);
    expect(isVersionNewer('0.1.0', 'bad')).toBe(false);
  });

  it('validates /version.json manifests and formats display versions with optional short commit', () => {
    expect(
      parseVersionManifest({
        version: '0.1.0',
        builtAt: '2026-12-06T12:00:00.000Z',
        commit: '370d8358c7295b',
      }),
    ).toEqual({
      version: '0.1.0',
      builtAt: '2026-12-06T12:00:00.000Z',
      commit: '370d835',
    });
    expect(parseVersionManifest({ version: '0.1.0', commit: null })).toEqual({
      version: '0.1.0',
      commit: null,
    });
    expect(parseVersionManifest({ version: '0.1.0', builtAt: '  ', commit: '' })).toEqual({
      version: '0.1.0',
    });
    expect(parseVersionManifest(null)).toBeNull();
    expect(parseVersionManifest('0.1.0')).toBeNull();
    expect(parseVersionManifest({ version: 123 })).toBeNull();
    expect(parseVersionManifest({ version: 'not-semver' })).toBeNull();

    expect(formatDisplayVersion('0.1.0', '370d8358c7')).toBe('v0.1.0 (370d835)');
    expect(formatDisplayVersion('0.1.0', '')).toBe('v0.1.0');
    expect(formatDisplayVersion('0.1.0', null)).toBe('v0.1.0');
    expect(formatDisplayVersion('0.1.0')).toBe('v0.1.0');
  });

  it('decides update actions for all combinations of remote version, SW states, and errors', () => {
    // Up-to-date even when builtAt/commit differ (diagnostic only)
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: { version: '0.1.0', builtAt: '2026-12-07T00:00:00Z', commit: 'abcdef1' },
        hasWaiting: false,
        hasInstalling: false,
        fetchFailed: false,
      }),
    ).toEqual({ kind: 'up-to-date', version: '0.1.0' });

    // Waiting SW with newer remote version
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: { version: '0.2.0' },
        hasWaiting: true,
        hasInstalling: false,
        fetchFailed: false,
      }),
    ).toEqual({ kind: 'apply-now', targetVersion: '0.2.0' });

    // Waiting SW on same version (hotfix deploy) -> generic targetVersion: null
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: { version: '0.1.0' },
        hasWaiting: true,
        hasInstalling: false,
        fetchFailed: false,
      }),
    ).toEqual({ kind: 'apply-now', targetVersion: null });

    // Waiting SW still wins even if version.json fetch failed
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: null,
        hasWaiting: true,
        hasInstalling: false,
        fetchFailed: true,
      }),
    ).toEqual({ kind: 'apply-now', targetVersion: null });

    // Remote newer, SW not waiting yet -> wait-for-sw
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: { version: '0.1.1' },
        hasWaiting: false,
        hasInstalling: false,
        fetchFailed: false,
      }),
    ).toEqual({ kind: 'wait-for-sw', targetVersion: '0.1.1' });

    // Same version, SW currently installing -> wait-for-sw with generic targetVersion
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: { version: '0.1.0' },
        hasWaiting: false,
        hasInstalling: true,
        fetchFailed: false,
      }),
    ).toEqual({ kind: 'wait-for-sw', targetVersion: null });

    // Fetch error with no waiting/installing SW -> error
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: null,
        hasWaiting: false,
        hasInstalling: false,
        fetchFailed: true,
      }),
    ).toEqual({ kind: 'error' });

    // Invalid manifest (remote null, no error) -> error
    expect(
      decideUpdateAction({
        currentVersion: '0.1.0',
        remote: null,
        hasWaiting: false,
        hasInstalling: false,
        fetchFailed: false,
      }),
    ).toEqual({ kind: 'error' });
  });
});
