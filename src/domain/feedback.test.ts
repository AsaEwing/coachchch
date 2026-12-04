// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  buildExerciseFeedbackUrl,
  buildGeneralFeedbackUrl,
  exerciseToFeedbackPayload,
  FEEDBACK_CONFIG,
  FeedbackConfig,
  type ExerciseFeedbackPayload,
  type GeneralFeedbackPayload,
} from './feedback';

const SAMPLE_CONFIG: FeedbackConfig = {
  exerciseRequest: {
    baseUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSample/viewform?usp=pp_url',
    entries: {
      nameZh: 'entry.101',
      nameEn: 'entry.102',
      primaryMuscles: 'entry.103',
      equipment: 'entry.104',
      mechanic: 'entry.105',
      loadType: 'entry.106',
      unilateral: 'entry.107',
      appVersion: 'entry.108',
      locale: 'entry.109',
    },
  },
  generalFeedback: {
    baseUrl: 'https://docs.google.com/forms/d/e/1FAIpQLGeneral/viewform?usp=pp_url',
    entries: {
      appVersion: 'entry.201',
      locale: 'entry.202',
      platform: 'entry.203',
      standalone: 'entry.204',
    },
  },
};

describe('FeedbackConfig schema', () => {
  it('validates the bundled config/feedback.json', () => {
    expect(FeedbackConfig.safeParse(FEEDBACK_CONFIG).success).toBe(true);
  });

  it('allows empty URLs, Google Forms and GitHub Issue URLs only', () => {
    expect(FeedbackConfig.safeParse(SAMPLE_CONFIG).success).toBe(true);
    expect(
      FeedbackConfig.safeParse({
        ...SAMPLE_CONFIG,
        generalFeedback: {
          ...SAMPLE_CONFIG.generalFeedback,
          baseUrl: 'https://github.com/AsaEwing/coachchch/issues/new?template=bug-report.yml',
        },
      }).success,
    ).toBe(true);
    expect(
      FeedbackConfig.safeParse({
        ...SAMPLE_CONFIG,
        generalFeedback: {
          ...SAMPLE_CONFIG.generalFeedback,
          baseUrl: 'https://forms.gle/example123',
        },
      }).success,
    ).toBe(true);
  });

  it('rejects non-HTTPS, invalid, or arbitrary third-party URLs', () => {
    for (const bad of [
      'http://docs.google.com/forms/d/e/1/viewform',
      'https://evil.example.com/collect',
      'not-a-url',
    ]) {
      const parsed = FeedbackConfig.safeParse({
        ...SAMPLE_CONFIG,
        generalFeedback: { ...SAMPLE_CONFIG.generalFeedback, baseUrl: bad },
      });
      expect(parsed.success).toBe(false);
    }
  });
});

describe('buildExerciseFeedbackUrl', () => {
  it('returns null when baseUrl is empty', () => {
    expect(
      buildExerciseFeedbackUrl(FEEDBACK_CONFIG, { appVersion: '0.1.0', locale: 'zh-TW' }),
    ).toBeNull();
  });

  it('prefills all §9.1 ① exercise fields and preserves existing query parameters', () => {
    const raw = buildExerciseFeedbackUrl(SAMPLE_CONFIG, {
      nameZh: '地雷管單臂推',
      nameEn: 'Landmine Single-arm Press',
      primaryMuscles: ['shoulders', 'chest'],
      equipment: ['barbell'],
      mechanic: 'compound',
      loadType: 'load',
      unilateral: true,
      appVersion: '0.1.0',
      locale: 'zh-TW',
    });
    expect(raw).not.toBeNull();
    const url = new URL(raw!);
    expect(url.searchParams.get('usp')).toBe('pp_url');
    expect(url.searchParams.get('entry.101')).toBe('地雷管單臂推');
    expect(url.searchParams.get('entry.102')).toBe('Landmine Single-arm Press');
    expect(url.searchParams.get('entry.103')).toBe('shoulders, chest');
    expect(url.searchParams.get('entry.104')).toBe('barbell');
    expect(url.searchParams.get('entry.105')).toBe('compound');
    expect(url.searchParams.get('entry.106')).toBe('load');
    expect(url.searchParams.get('entry.107')).toBe('yes');
    expect(url.searchParams.get('entry.108')).toBe('0.1.0');
    expect(url.searchParams.get('entry.109')).toBe('zh-TW');
  });

  it('omits empty values and handles unilateral=false and unmapped entry keys', () => {
    const partialConfig: FeedbackConfig = {
      ...SAMPLE_CONFIG,
      exerciseRequest: {
        ...SAMPLE_CONFIG.exerciseRequest,
        entries: { ...SAMPLE_CONFIG.exerciseRequest.entries, nameEn: '' },
      },
    };
    const raw = buildExerciseFeedbackUrl(partialConfig, {
      nameZh: '測試動作',
      nameEn: 'Ignored Because Unmapped',
      unilateral: false,
      appVersion: '0.1.0',
      locale: 'en',
    });
    const url = new URL(raw!);
    expect(url.searchParams.get('entry.101')).toBe('測試動作');
    expect(url.searchParams.has('entry.102')).toBe(false);
    expect(url.searchParams.has('entry.103')).toBe(false);
    expect(url.searchParams.has('entry.105')).toBe(false);
    expect(url.searchParams.get('entry.107')).toBe('no');
  });

  it('maps a custom Exercise via exerciseToFeedbackPayload', () => {
    const payload = exerciseToFeedbackPayload(
      {
        name: { 'zh-TW': '地雷管深蹲' },
        primaryMuscles: ['quadriceps'],
        equipment: ['barbell'],
        mechanic: null,
        loadType: 'load',
        unilateral: false,
      },
      { appVersion: '0.1.0', locale: 'zh-TW' },
    );
    expect(payload).toEqual({
      nameZh: '地雷管深蹲',
      nameEn: null,
      primaryMuscles: ['quadriceps'],
      equipment: ['barbell'],
      mechanic: null,
      loadType: 'load',
      unilateral: false,
      appVersion: '0.1.0',
      locale: 'zh-TW',
    });

    const enOnly = exerciseToFeedbackPayload(
      {
        name: { en: 'Sled Push' },
        primaryMuscles: ['quadriceps'],
        equipment: ['other'],
        mechanic: 'compound',
        loadType: 'distance',
        unilateral: false,
      },
      { appVersion: '0.1.0', locale: 'en' },
    );
    expect(enOnly.nameZh).toBeNull();
    expect(enOnly.nameEn).toBe('Sled Push');
  });

  it('never leaks trainee or training data even if passed via an unsafe cast', () => {
    const leaky = {
      nameZh: '測試深蹲',
      appVersion: '0.1.0',
      locale: 'zh-TW',
      trainee: '虛構小明',
      traineeId: '01J00000000000000000000001',
      notes: '右膝舊傷',
      sessions: [{ load: 120, reps: 5 }],
      bodyweight: 72,
    } as unknown as ExerciseFeedbackPayload;
    const raw = buildExerciseFeedbackUrl(SAMPLE_CONFIG, leaky)!;
    for (const secret of ['虛構小明', '01J00000000000000000000001', '右膝舊傷', '120', '72']) {
      expect(decodeURIComponent(raw)).not.toContain(secret);
    }
  });
});

describe('buildGeneralFeedbackUrl', () => {
  it('returns null when baseUrl is empty', () => {
    expect(
      buildGeneralFeedbackUrl(FEEDBACK_CONFIG, {
        appVersion: '0.1.0',
        locale: 'zh-TW',
        platform: 'iOS',
        standalone: false,
      }),
    ).toBeNull();
  });

  it('prefills §9.1 ② fields and excludes any trainee/session data', () => {
    const leaky = {
      appVersion: '0.1.0',
      locale: 'zh-TW',
      platform: 'iOS',
      standalone: true,
      ownerName: '虛構教練',
      trainees: ['虛構小華'],
      sessions: ['2026-12-01'],
    } as unknown as GeneralFeedbackPayload;
    const raw = buildGeneralFeedbackUrl(SAMPLE_CONFIG, leaky)!;
    const url = new URL(raw);
    expect(url.searchParams.get('entry.201')).toBe('0.1.0');
    expect(url.searchParams.get('entry.202')).toBe('zh-TW');
    expect(url.searchParams.get('entry.203')).toBe('iOS');
    expect(url.searchParams.get('entry.204')).toBe('yes');
    expect([...url.searchParams.keys()]).toEqual([
      'usp',
      'entry.201',
      'entry.202',
      'entry.203',
      'entry.204',
    ]);
    for (const secret of ['虛構教練', '虛構小華', '2026-12-01']) {
      expect(decodeURIComponent(raw)).not.toContain(secret);
    }
  });

  it('encodes standalone=false as no', () => {
    const raw = buildGeneralFeedbackUrl(SAMPLE_CONFIG, {
      appVersion: '0.1.0',
      locale: 'en',
      platform: 'macOS',
      standalone: false,
    })!;
    expect(new URL(raw).searchParams.get('entry.204')).toBe('no');
  });
});
