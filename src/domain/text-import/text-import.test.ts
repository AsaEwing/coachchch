// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids';
import { Session } from '../schema/session';
import { makeImportAlias, makeSession } from '../test-fixtures';
import {
  buildLocalIsoDateTime,
  buildTextImportPayload,
  CANDIDATE_THRESHOLD,
  cleanCustomExerciseName,
  detectSource,
  diceBigramSimilarity,
  EQUIPMENT_BONUS,
  findDuplicate,
  formatValidIsoDate,
  formatValidTime,
  GUESS_THRESHOLD,
  gymworkParser,
  hevyParser,
  inferEquipmentFromHint,
  looksLikeSetLine,
  matchExercise,
  MAX_CANDIDATES,
  MAX_FUZZY_SCORE,
  normalizeExerciseName,
  parseWeightAndReps,
  parseWorkoutText,
  shouldRememberItem,
  type MatchableExercise,
} from './index';
import { GYMWORK_SAMPLE, HEVY_SAMPLE } from './fixtures';

describe('text-import parsers', () => {
  it('detects and parses the Hevy Chinese sample with exact decimals and equipment hints', () => {
    expect(detectSource(HEVY_SAMPLE)).toBe('hevy');
    const parsed = parseWorkoutText(HEVY_SAMPLE);
    expect(parsed).not.toBeNull();
    expect(parsed!.source).toBe('hevy');
    expect(parsed!.title).toBe('第二天 拉-背肩');
    expect(parsed!.date).toBe('2026-08-13');
    expect(parsed!.startTime).toBe('20:21');
    expect(parsed!.durationMin).toBeUndefined();
    expect(parsed!.unparsedLines).toEqual([]);
    expect(parsed!.exercises).toHaveLength(6);

    expect(parsed!.exercises[0]).toEqual({
      externalName: '闊背肌下拉 （滑輪機）',
      equipmentHint: '滑輪機',
      sets: [
        { weight: { value: 28.5, unit: 'kg' }, reps: 8 },
        { weight: { value: 35.5, unit: 'kg' }, reps: 8 },
        { weight: { value: 40, unit: 'kg' }, reps: 8 },
        { weight: { value: 40, unit: 'kg' }, reps: 8 },
        { weight: { value: 40, unit: 'kg' }, reps: 8 },
      ],
    });
    expect(parsed!.exercises[1]).toEqual({
      externalName: '坐姿滑輪划船 - 直握把',
      sets: [
        { weight: { value: 50, unit: 'kg' }, reps: 8 },
        { weight: { value: 50, unit: 'kg' }, reps: 8 },
        { weight: { value: 45, unit: 'kg' }, reps: 8 },
        { weight: { value: 45, unit: 'kg' }, reps: 8 },
      ],
    });
    expect(parsed!.exercises[2]!.sets).toEqual([
      { weight: { value: 40, unit: 'kg' }, reps: 8 },
      { weight: { value: 36.25, unit: 'kg' }, reps: 8 },
      { weight: { value: 36.25, unit: 'kg' }, reps: 8 },
      { weight: { value: 32.25, unit: 'kg' }, reps: 8 },
      { weight: { value: 32.25, unit: 'kg' }, reps: 8 },
    ]);
    expect(parsed!.exercises[3]!.sets).toHaveLength(8);
    expect(parsed!.exercises[3]!.sets[0]).toEqual({ weight: { value: 2.5, unit: 'kg' }, reps: 10 });
    expect(parsed!.exercises[3]!.sets[6]).toEqual({
      weight: { value: 3.75, unit: 'kg' },
      reps: 10,
    });
    expect(parsed!.exercises[3]!.sets[7]).toEqual({
      weight: { value: 3.75, unit: 'kg' },
      reps: 10,
    });
    expect(parsed!.exercises[4]).toEqual({
      externalName: '等側划船 （訓練機）',
      equipmentHint: '訓練機',
      sets: [
        { weight: { value: 32, unit: 'kg' }, reps: 8 },
        { weight: { value: 32, unit: 'kg' }, reps: 8 },
        { weight: { value: 32, unit: 'kg' }, reps: 8 },
      ],
    });
    expect(parsed!.exercises[5]).toEqual({
      externalName: '傳教式彎舉 （訓練機）',
      equipmentHint: '訓練機',
      sets: [
        { weight: { value: 46, unit: 'kg' }, reps: 6 },
        { weight: { value: 41.5, unit: 'kg' }, reps: 6 },
        { weight: { value: 41.5, unit: 'kg' }, reps: 5 },
        { weight: { value: 39, unit: 'kg' }, reps: 6 },
        { weight: { value: 32, unit: 'kg' }, reps: 6 },
      ],
    });
  });

  it('detects and parses the Gymwork sample preserving 70 lb unit and durationMin', () => {
    expect(detectSource(GYMWORK_SAMPLE)).toBe('gymwork');
    const parsed = parseWorkoutText(GYMWORK_SAMPLE);
    expect(parsed).not.toBeNull();
    expect(parsed!.source).toBe('gymwork');
    expect(parsed!.title).toBe('My 拉');
    expect(parsed!.date).toBe('2026-12-06');
    expect(parsed!.startTime).toBeUndefined();
    expect(parsed!.durationMin).toBe(111);
    expect(parsed!.unparsedLines).toEqual([]);
    expect(parsed!.exercises).toEqual([
      {
        externalName: '單臂滑輪划船',
        sets: [
          { weight: { value: 34.5, unit: 'kg' }, reps: 8 },
          { weight: { value: 34.5, unit: 'kg' }, reps: 8 },
          { weight: { value: 34.5, unit: 'kg' }, reps: 8 },
        ],
      },
      {
        externalName: '高位划船機',
        sets: [
          { weight: { value: 70, unit: 'lb' }, reps: 8 },
          { weight: { value: 70, unit: 'lb' }, reps: 8 },
          { weight: { value: 80, unit: 'lb' }, reps: 8 },
        ],
      },
      {
        externalName: '二頭彎舉機',
        sets: [
          { weight: { value: 25, unit: 'kg' }, reps: 10 },
          { weight: { value: 25, unit: 'kg' }, reps: 10 },
          { weight: { value: 25, unit: 'kg' }, reps: 9 },
        ],
      },
    ]);
  });

  it('supports Hevy English format (Set N / lbs), thousands commas, half-width parens, unparsed lines, and skips empty exercises', () => {
    const enHevy = `Push Day
2026-09-01 09:05

Bench Press (Barbell)
Set 1: 1,005 lbs x 5
Set 2: 225 lb x 8
Set W: 135 lbs x 10
Set 3: 60 sec

Empty Exercise With No Sets

Plank
30 sec

Total volume: 5,000 lb
Calories: 200 kcal
https://hevy.com/workout/EXAMPLE999`;

    const parsed = parseWorkoutText(enHevy)!;
    expect(parsed.source).toBe('hevy');
    expect(parsed.date).toBe('2026-09-01');
    expect(parsed.startTime).toBe('09:05');
    expect(parsed.exercises).toEqual([
      {
        externalName: 'Bench Press (Barbell)',
        equipmentHint: 'Barbell',
        sets: [
          { weight: { value: 1005, unit: 'lb' }, reps: 5 },
          { weight: { value: 225, unit: 'lb' }, reps: 8 },
          { weight: { value: 135, unit: 'lb' }, reps: 10 },
        ],
      },
    ]);
    expect(parsed.unparsedLines).toEqual(['Set 3: 60 sec', '30 sec']);
  });

  it('handles edge cases: empty text, unknown source, forced source, orphan sets, invalid dates/times/durations', () => {
    expect(detectSource('')).toBeNull();
    expect(parseWorkoutText('')).toBeNull();
    expect(detectSource('Random workout text')).toBeNull();
    expect(parseWorkoutText('Random workout text')).toBeNull();

    // Hevy forced parse without date, orphan set before exercise, ISO date without time, zh date without time
    const hevyNoDate = parseWorkoutText(
      'Title Only\n組 1: 20 kg x 5\nSquat\n組 1: 100 kg x 5',
      'hevy',
    )!;
    expect(hevyNoDate.date).toBeUndefined();
    expect(hevyNoDate.unparsedLines).toEqual(['組 1: 20 kg x 5']);
    expect(hevyNoDate.exercises).toHaveLength(1);

    const hevyZhNoTime = hevyParser.parse('Title\n2026年8月13日\nSquat\n組 1: 60 kg x 8');
    expect(hevyZhNoTime.date).toBe('2026-08-13');
    expect(hevyZhNoTime.startTime).toBeUndefined();

    const hevyIsoNoTime = hevyParser.parse('Title\n2026-08-13\nSquat\n組 1: 60 kg x 8');
    expect(hevyIsoNoTime.date).toBe('2026-08-13');
    expect(hevyIsoNoTime.startTime).toBeUndefined();

    // Gymwork forced parse: plain title, orphan set, hours-only & minutes-only & invalid duration, bad set line, equipment hint
    const gymOrphan = gymworkParser.parse(
      'Plain Title\n2026年 1月 2日\n0小時0分\n10kg x 5次\n深蹲 (槓鈴)\n60kg x 5次\n30秒',
    );
    expect(gymOrphan.title).toBe('Plain Title');
    expect(gymOrphan.date).toBe('2026-01-02');
    expect(gymOrphan.durationMin).toBeUndefined();
    expect(gymOrphan.unparsedLines).toEqual(['0小時0分', '10kg x 5次', '30秒']);
    expect(gymOrphan.exercises[0]).toEqual({
      externalName: '深蹲 (槓鈴)',
      equipmentHint: '槓鈴',
      sets: [{ weight: { value: 60, unit: 'kg' }, reps: 5 }],
    });

    expect(gymworkParser.parse('[A]\n45分\n槓鈴划船\n50kg x 8次').durationMin).toBe(45);
    expect(gymworkParser.parse('[A]\n2小時\n槓鈴划船\n50kg x 8次').durationMin).toBe(120);
    expect(
      gymworkParser.parse('[A]\n分鐘不合格式\n槓鈴划船\n50kg x 8次').durationMin,
    ).toBeUndefined();

    // Common helpers edge cases
    expect(parseWeightAndReps('50 kg x 0')).toBeNull();
    expect(parseWeightAndReps('invalid')).toBeNull();
    expect(formatValidIsoDate(2026, 2, 30)).toBeUndefined();
    expect(formatValidIsoDate(2026, 13, 1)).toBeUndefined();
    expect(formatValidTime(25, 0)).toBeUndefined();
    expect(formatValidTime(12, 60)).toBeUndefined();
    expect(cleanCustomExerciseName('闊背肌下拉 （滑輪機）')).toBe('闊背肌下拉');
    expect(cleanCustomExerciseName('(Only Parens)')).toBe('(Only Parens)');
    expect(looksLikeSetLine('組 1: invalid')).toBe(true);
  });
});

describe('text-import exercise matching', () => {
  const lib: MatchableExercise[] = [
    {
      id: 'cable_lat_pulldown',
      tier: 'default',
      name: { 'zh-TW': '滑輪下拉（寬握）', en: 'Wide-Grip Lat Pulldown' },
      aliases: ['闊背肌下拉'],
      equipment: ['cable'],
    },
    {
      id: 'cable_seated_row',
      tier: 'default',
      name: { 'zh-TW': '坐姿纜繩划船', en: 'Seated Cable Row' },
      equipment: ['cable'],
    },
    {
      id: 'machine_preacher_curl',
      tier: 'default',
      name: { 'zh-TW': '機械牧師椅彎舉', en: 'Machine Preacher Curl' },
      aliases: ['機械傳教士彎舉'],
      equipment: ['machine'],
    },
    {
      id: 'bb_preacher_curl',
      tier: 'default',
      name: { 'zh-TW': '槓鈴牧師椅彎舉', en: 'Preacher Curl' },
      equipment: ['barbell'],
    },
    {
      id: 'more_row',
      tier: 'more',
      name: { 'zh-TW': '坐姿划船', en: 'Seated Row' },
      equipment: ['machine'],
    },
    {
      id: 'en_only_ex',
      tier: 'more',
      name: { en: 'Single Arm Fly' },
      equipment: ['cable'],
    },
    {
      id: `custom:${uuidv7()}`,
      tier: 'default',
      name: { 'zh-TW': '自訂中文動作' },
      equipment: [],
    },
  ];

  it('exports named thresholds and computes normalized names & Dice bigram similarity', () => {
    expect(GUESS_THRESHOLD).toBe(0.45);
    expect(CANDIDATE_THRESHOLD).toBe(0.3);
    expect(EQUIPMENT_BONUS).toBe(0.15);
    expect(MAX_FUZZY_SCORE).toBe(0.99);
    expect(MAX_CANDIDATES).toBe(3);

    expect(normalizeExerciseName('坐姿滑輪划船 - 直握把 （滑輪機）')).toBe('坐姿滑輪划船直握把');
    expect(diceBigramSimilarity('', 'abc')).toBe(0);
    expect(diceBigramSimilarity('abc', 'abc')).toBe(1);
    expect(diceBigramSimilarity('a', 'b')).toBe(0);
    expect(diceBigramSimilarity('a', 'ab')).toBe(0);
    expect(diceBigramSimilarity('abab', 'ab')).toBeCloseTo((2 * 1) / (3 + 1));
    expect(inferEquipmentFromHint(undefined)).toBeNull();
    expect(inferEquipmentFromHint('滑輪機')).toBe('cable');
    expect(inferEquipmentFromHint('未知器材')).toBeNull();
    expect(inferEquipmentFromHint(undefined, '滑輪繩索下壓')).toBe('cable');
    expect(inferEquipmentFromHint(undefined, '滑輪下拉機')).toBe('cable');
    expect(inferEquipmentFromHint(undefined, '靠胸啞鈴後三角飛鳥')).toBe('dumbbell');
    expect(inferEquipmentFromHint(undefined, '機械式臥推')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '下斜胸推機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '坐姿推機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '腿推機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '高位划船機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '夾胸機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '蝴蝶機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '二頭彎舉機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '腿伸展機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '坐姿提踵機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '哈克深蹲機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '史密斯機')).toBe('machine');
    expect(inferEquipmentFromHint(undefined, '臥推')).toBeNull();
    expect(inferEquipmentFromHint(undefined, '深蹲')).toBeNull();
    expect(inferEquipmentFromHint(undefined, '伏地挺身')).toBeNull();
    expect(inferEquipmentFromHint(undefined, '紙飛機伸展')).toBeNull();
    expect(inferEquipmentFromHint(undefined, '手機架')).toBeNull();
    expect(inferEquipmentFromHint('未知器材', '滑輪繩索下壓')).toBe('cable');
    expect(inferEquipmentFromHint('啞鈴', '滑輪繩索下壓')).toBe('dumbbell');
  });

  it('handles all 4 statuses: remembered, matched, guess (with equipment bonus), and new', () => {
    const alias = makeImportAlias({
      source: 'hevy',
      externalName: normalizeExerciseName('等側划船 （訓練機）'),
      exerciseId: 'more_row',
    });
    const deletedAlias = makeImportAlias({
      source: 'hevy',
      externalName: normalizeExerciseName('未知飛鳥'),
      exerciseId: 'more_row',
      deletedAt: '2026-12-01T00:00:00Z',
    });
    const danglingAlias = makeImportAlias({
      source: 'hevy',
      externalName: normalizeExerciseName('已刪自訂動作'),
      exerciseId: `custom:${uuidv7()}`,
    });

    // 1. remembered
    const remembered = matchExercise(
      '等側划船 （訓練機）',
      '訓練機',
      lib,
      [alias, deletedAlias, danglingAlias],
      'hevy',
    );
    expect(remembered.status).toBe('remembered');
    expect(remembered.exerciseId).toBe('more_row');

    // Source mismatch does not match remembered alias when source is specified
    const otherSource = matchExercise('等側划船 （訓練機）', '訓練機', lib, [alias], 'gymwork');
    expect(otherSource.status).not.toBe('remembered');

    // Deleted or dangling aliases are ignored
    expect(matchExercise('已刪自訂動作', undefined, lib, [danglingAlias], 'hevy').status).toBe(
      'new',
    );

    // 2. matched (exact normalized match against alias or name)
    const matched = matchExercise('闊背肌下拉 （滑輪機）', '滑輪機', lib, [], 'hevy');
    expect(matched.status).toBe('matched');
    expect(matched.exerciseId).toBe('cable_lat_pulldown');

    // 3. guess with equipment bonus (+0.15, capped at 0.99)
    // A name without equipment keywords gets the bonus only when a hint is supplied
    const guessNoBonus = matchExercise('坐姿直握划船', undefined, lib, [], 'hevy');
    const guessWithBonus = matchExercise('坐姿直握划船', '滑輪機', lib, [], 'hevy');
    expect(guessWithBonus.status).toBe('guess');
    expect(guessWithBonus.exerciseId).toBe('cable_seated_row');
    expect(guessWithBonus.candidates.length).toBeLessThanOrEqual(MAX_CANDIDATES);
    expect(guessWithBonus.candidates[0]!.score).toBeGreaterThan(guessNoBonus.candidates[0]!.score);
    expect(guessWithBonus.candidates[0]!.score).toBeLessThanOrEqual(MAX_FUZZY_SCORE);
    for (const c of guessWithBonus.candidates) {
      expect(c.score).toBeGreaterThanOrEqual(CANDIDATE_THRESHOLD);
    }

    // A name containing an equipment keyword (「滑輪」) automatically gets the same equipment bonus without a hint
    const inferredFromName = matchExercise('坐姿滑輪划船', undefined, lib, [], 'hevy');
    const explicitHint = matchExercise('坐姿滑輪划船', '滑輪機', lib, [], 'hevy');
    expect(inferredFromName.status).toBe('guess');
    expect(inferredFromName.exerciseId).toBe('cable_seated_row');
    expect(inferredFromName.candidates[0]!.score).toBe(explicitHint.candidates[0]!.score);

    // 4. new (unrecognized name, and empty normalized name)
    const isNew = matchExercise('完全不存在的神秘動作', undefined, lib, [], 'hevy');
    expect(isNew.status).toBe('new');
    expect(isNew.exerciseId).toBeUndefined();
    expect(matchExercise('（）', undefined, lib, []).status).toBe('new');
  });

  it('supports localized library aliases for exact/fuzzy matching while preserving remembered ImportAlias precedence', () => {
    const customId = `custom:${uuidv7()}`;
    const localizedLib: MatchableExercise[] = [
      {
        id: 'machine_chest_press',
        tier: 'default',
        name: { 'zh-TW': '坐姿胸推機', en: 'Machine Bench Press' },
        aliases: { 'zh-TW': ['機械式臥推', '機械臥推', '胸推機'] },
        equipment: ['machine'],
      },
      {
        id: customId,
        tier: 'default',
        name: { 'zh-TW': '自訂機械胸推' },
        equipment: ['machine'],
      },
    ];

    // Exact match against localized alias
    expect(matchExercise('機械式臥推', undefined, localizedLib, [], 'gymwork')).toMatchObject({
      status: 'matched',
      exerciseId: 'machine_chest_press',
    });

    // Fuzzy match scores against aliases too (取正式名稱與別名的最高分)
    const fuzzyAlias = matchExercise('機械式平躺臥推', undefined, localizedLib, [], 'gymwork');
    expect(fuzzyAlias.status).toBe('guess');
    expect(fuzzyAlias.exerciseId).toBe('machine_chest_press');

    // Remembered ImportAlias pointing to a custom exercise still takes precedence over a library alias
    const userAlias = makeImportAlias({
      source: 'gymwork',
      externalName: normalizeExerciseName('機械式臥推'),
      exerciseId: customId,
    });
    const remembered = matchExercise('機械式臥推', undefined, localizedLib, [userAlias], 'gymwork');
    expect(remembered.status).toBe('remembered');
    expect(remembered.exerciseId).toBe(customId);
  });
});

describe('text-import duplicate detection & session building', () => {
  it('detects duplicate by trainee session date + case-insensitive trimmed title', () => {
    const traineeId = uuidv7();
    const sOtherDay = makeSession(traineeId, '2026-08-12', [], { title: '第二天 拉-背肩' });
    const s1 = makeSession(traineeId, '2026-08-13', [], { title: '  第二天 拉-背肩 ' });
    const sDeleted = makeSession(traineeId, '2026-12-06', [], {
      title: 'My 拉',
      deletedAt: '2026-12-06T00:00:00Z',
    });
    const sUntitle = makeSession(traineeId, '2026-08-13', []);

    expect(
      findDuplicate([sOtherDay, sUntitle, s1, sDeleted], {
        title: '第二天 拉-背肩',
        date: '2026-08-13',
      }),
    ).toBe(s1);
    expect(findDuplicate([s1], { title: '第二天 拉-背肩', date: undefined }, '2026-08-13')).toBe(
      s1,
    );
    expect(findDuplicate([sDeleted], { title: 'my 拉', date: '2026-12-06' })).toBeNull();
    expect(findDuplicate([s1], { title: '不同標題', date: '2026-08-13' })).toBeNull();
    expect(findDuplicate([s1], { title: '   ', date: '2026-08-13' })).toBeNull();
    expect(findDuplicate([s1], { title: '第二天 拉-背肩' })).toBeNull();
  });

  it('builds valid v4 Session, custom exercises, and remembered ImportAliases with exact timestamp rules', () => {
    const traineeId = uuidv7();
    const parsedHevy = parseWorkoutText(HEVY_SAMPLE)!;
    const existingAlias = makeImportAlias({
      source: 'hevy',
      externalName: normalizeExerciseName(parsedHevy.exercises[1]!.externalName),
      exerciseId: 'cable_seated_row',
    });

    const items = [
      // 0: matched (unchanged) -> should NOT be remembered
      {
        externalName: parsedHevy.exercises[0]!.externalName,
        equipmentHint: parsedHevy.exercises[0]!.equipmentHint,
        match: { status: 'matched' as const, exerciseId: 'cable_lat_pulldown', candidates: [] },
        choice: { kind: 'exercise' as const, exerciseId: 'cable_lat_pulldown' },
        userChanged: false,
      },
      // 1: remembered, manually overridden -> SHOULD update existing alias id
      {
        externalName: parsedHevy.exercises[1]!.externalName,
        match: { status: 'remembered' as const, exerciseId: 'cable_seated_row', candidates: [] },
        choice: { kind: 'exercise' as const, exerciseId: 'bb_bent_over_row' },
        userChanged: true,
      },
      // 2: guess confirmed -> SHOULD remember
      {
        externalName: parsedHevy.exercises[2]!.externalName,
        match: { status: 'guess' as const, exerciseId: 'cable_seated_row', candidates: [] },
        choice: { kind: 'exercise' as const, exerciseId: 'cable_seated_row' },
        userChanged: false,
      },
      // 3: skip -> omitted from entries & aliases
      {
        externalName: parsedHevy.exercises[3]!.externalName,
        match: { status: 'new' as const, candidates: [] },
        choice: { kind: 'skip' as const },
        userChanged: true,
      },
      // 4: new custom exercise (with equipmentHint) -> created & remembered
      {
        externalName: parsedHevy.exercises[4]!.externalName,
        equipmentHint: parsedHevy.exercises[4]!.equipmentHint,
        match: { status: 'new' as const, candidates: [] },
        choice: { kind: 'new' as const },
        userChanged: false,
      },
      // 5: same normalized name as #4 (test dedup of new custom exercise)
      {
        externalName: '等側划船 (訓練機)',
        equipmentHint: '訓練機',
        match: { status: 'new' as const, candidates: [] },
        choice: { kind: 'new' as const },
        userChanged: false,
      },
    ];

    expect(shouldRememberItem(items[0]!)).toBe(false);
    expect(shouldRememberItem(items[1]!)).toBe(true);
    expect(shouldRememberItem(items[2]!)).toBe(true);
    expect(shouldRememberItem(items[3]!)).toBe(false);
    expect(shouldRememberItem(items[4]!)).toBe(true);

    const otherSourceAlias = makeImportAlias({
      source: 'gymwork',
      externalName: normalizeExerciseName(parsedHevy.exercises[1]!.externalName),
      exerciseId: 'cable_seated_row',
    });

    const built = buildTextImportPayload({
      parsed: parsedHevy,
      items,
      traineeId,
      resolvedDate: '2026-08-13',
      locale: 'zh-TW',
      rememberAliases: true,
      existingAliases: [existingAlias, otherSourceAlias],
      tzOffsetMinutes: 480,
    });

    // Validate Session passes Zod schema
    const nowIso = '2026-12-06T12:00:00Z';
    expect(
      Session.safeParse({ ...built.session, createdAt: nowIso, updatedAt: nowIso }).success,
    ).toBe(true);
    expect(built.session.title).toBe('第二天 拉-背肩');
    expect(built.session.date).toBe('2026-08-13');
    expect(built.session.startedAt).toBe('2026-08-13T20:21:00+08:00');
    expect(built.session.endedAt).toBeNull();
    expect(built.session.durationMin).toBeUndefined();
    expect(built.session.entries).toHaveLength(5);
    expect(built.session.entries[0]!.sets.every((s) => s.completed && s.type === 'working')).toBe(
      true,
    );

    // 1 deduped custom exercise with clean name and inferred equipment
    expect(built.newCustomExercises).toHaveLength(1);
    expect(built.newCustomExercises[0]!.name).toEqual({ 'zh-TW': '等側划船' });
    expect(built.newCustomExercises[0]!.equipment).toEqual(['machine']);

    // 3 remembered aliases: overridden #1 (reusing existingAlias.id), confirmed guess #2, new custom #4
    expect(built.aliasesToSave).toHaveLength(3);
    expect(built.aliasesToSave.find((a) => a.id === existingAlias.id)?.exerciseId).toBe(
      'bb_bent_over_row',
    );
    expect(
      built.aliasesToSave.find((a) => a.exerciseId === built.newCustomExercises[0]!.id),
    ).toBeDefined();

    // Gymwork: no startTime -> startedAt null, endedAt null, durationMin 111
    const parsedGym = parseWorkoutText(GYMWORK_SAMPLE)!;
    const builtGym = buildTextImportPayload({
      parsed: parsedGym,
      items: parsedGym.exercises.map((e) => ({
        externalName: e.externalName,
        match: { status: 'new' as const, candidates: [] },
        choice: { kind: 'new' as const },
        userChanged: false,
      })),
      traineeId,
      resolvedDate: '2026-12-06',
      locale: 'en',
      rememberAliases: false,
      existingAliases: [],
    });
    expect(builtGym.session.startedAt).toBeNull();
    expect(builtGym.session.endedAt).toBeNull();
    expect(builtGym.session.durationMin).toBe(111);
    expect(builtGym.aliasesToSave).toEqual([]);
    expect(builtGym.newCustomExercises[0]!.name).toEqual({ en: '單臂滑輪划船' });
    expect(builtGym.newCustomExercises[0]!.equipment).toEqual(['cable']);
    expect(builtGym.newCustomExercises[1]!.equipment).toEqual(['machine']);
    expect(builtGym.newCustomExercises[2]!.equipment).toEqual(['machine']);

    // Custom exercise whose name has no equipment keyword gets empty equipment array
    const builtNoEq = buildTextImportPayload({
      parsed: {
        ...parsedGym,
        exercises: [{ externalName: '臥推', sets: parsedGym.exercises[0]!.sets }],
      },
      items: [
        {
          externalName: '臥推',
          match: { status: 'new', candidates: [] },
          choice: { kind: 'new' },
          userChanged: false,
        },
      ],
      traineeId,
      resolvedDate: '2026-12-06',
      locale: 'zh-TW',
      rememberAliases: false,
      existingAliases: [],
    });
    expect(builtNoEq.newCustomExercises[0]!.equipment).toEqual([]);

    // Both startTime AND durationMin -> computes endedAt, plus negative tz offset formatting
    const builtBoth = buildTextImportPayload({
      parsed: { ...parsedHevy, title: '', durationMin: 90, exercises: [parsedHevy.exercises[0]!] },
      items: [items[0]!],
      traineeId,
      resolvedDate: '2026-08-13',
      locale: 'zh-TW',
      rememberAliases: false,
      existingAliases: [],
      tzOffsetMinutes: -300,
    });
    expect(builtBoth.session.startedAt).toBe('2026-08-13T20:21:00-05:00');
    expect(builtBoth.session.endedAt).toBe('2026-08-13T21:51:00-05:00');
    expect(builtBoth.session.title).toBeUndefined();

    // Default local timezone path
    expect(buildLocalIsoDateTime('2026-08-13', '20:21')).toMatch(
      /^2026-08-13T20:21:00[+-]\d{2}:\d{2}$/,
    );
    const builtDefaultTzBoth = buildTextImportPayload({
      parsed: {
        ...parsedHevy,
        durationMin: 60,
        exercises: [parsedHevy.exercises[0]!, parsedHevy.exercises[1]!],
      },
      items: [items[0]!],
      traineeId,
      resolvedDate: '2026-08-13',
      locale: 'zh-TW',
      rememberAliases: false,
      existingAliases: [],
    });
    expect(builtDefaultTzBoth.session.entries).toHaveLength(1);
    expect(builtDefaultTzBoth.session.endedAt).toMatch(/^2026-08-13T21:21:00[+-]\d{2}:\d{2}$/);

    // Verify unmatchedToRecord records ANY final choice 'new' or 'skip', including a 'guess' changed to 'skip'
    const builtUnmatched = buildTextImportPayload({
      parsed: {
        ...parsedHevy,
        exercises: parsedHevy.exercises.slice(0, 3),
      },
      items: [
        {
          externalName: parsedHevy.exercises[0]!.externalName,
          match: { status: 'matched', exerciseId: 'cable_lat_pulldown', candidates: [] },
          choice: { kind: 'exercise', exerciseId: 'cable_lat_pulldown' },
          userChanged: false,
        },
        {
          externalName: parsedHevy.exercises[1]!.externalName,
          match: { status: 'guess', exerciseId: 'cable_seated_row', candidates: [] },
          choice: { kind: 'skip' },
          userChanged: true,
        },
        {
          externalName: parsedHevy.exercises[2]!.externalName,
          match: { status: 'new', candidates: [] },
          choice: { kind: 'new' },
          userChanged: false,
        },
      ],
      traineeId,
      resolvedDate: '2026-08-13',
      locale: 'zh-TW',
      rememberAliases: true,
      existingAliases: [],
    });
    expect(builtUnmatched.customOrigin).toBe('hevy');
    expect(builtUnmatched.unmatchedToRecord).toEqual([
      { source: 'hevy', name: parsedHevy.exercises[1]!.externalName, outcome: 'skipped' },
      { source: 'hevy', name: parsedHevy.exercises[2]!.externalName, outcome: 'custom' },
    ]);
  });
});
