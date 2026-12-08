// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
// Validates all committed data/templates/*.json files against the exercise library and pattern allowlist (runs in CI via npm test).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BEGINNER_UNSAFE_FIRST,
  PATTERN_EXERCISES,
  SPLIT_TEMPLATE_LIST,
  SPLIT_TEMPLATES,
  SplitTemplate,
  type SlotPattern,
  type WizardEquipment,
} from '../src/domain/program-wizard';
import { LibraryExercise } from '../src/domain/schema/library';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const templateFiles = readdirSync('data/templates')
  .filter((f) => f.endsWith('.json'))
  .sort();

const exerciseFiles = readdirSync('data/exercises').filter((f) => f.endsWith('.json'));
const exerciseMap = new Map(
  exerciseFiles.map((f) => {
    const ex = LibraryExercise.parse(readJson(`data/exercises/${f}`));
    return [ex.id, ex] as const;
  }),
);

const STRICT_ISOLATION_PATTERNS = new Set<SlotPattern>([
  'isolation_push',
  'isolation_chest',
  'isolation_pull',
  'isolation_traps',
  'isolation_glute',
  'biceps',
  'triceps',
  'calves',
]);

const NEW_TEMPLATE_IDS = new Set([
  'push-B',
  'pull-B',
  'legs-B',
  'chest-back',
  'shoulders-arms',
  'chest',
  'back',
  'shoulders',
  'arms',
  'torso',
  'limbs',
  'lower-glute',
]);

describe('data/templates', () => {
  const parsed = templateFiles.map((file) => ({
    file,
    tpl: SplitTemplate.parse(readJson(`data/templates/${file}`)),
  }));

  it('contains all 22 expected templates matching SPLIT_TEMPLATE_LIST and filenames', () => {
    expect(parsed).toHaveLength(22);
    expect(SPLIT_TEMPLATE_LIST).toHaveLength(22);
    for (const { file, tpl } of parsed) {
      expect(file).toBe(`${tpl.id}.json`);
      expect(SPLIT_TEMPLATES[tpl.id]).toEqual(tpl);
    }
  });

  it('every exercise in PATTERN_EXERCISES exists in data/exercises/ with a zh-TW name', () => {
    for (const [pattern, ids] of Object.entries(PATTERN_EXERCISES)) {
      expect(ids.length, `pattern ${pattern} has no allowed exercises`).toBeGreaterThan(0);
      for (const id of ids) {
        const ex = exerciseMap.get(id);
        expect(ex, `PATTERN_EXERCISES.${pattern} references unknown "${id}"`).toBeDefined();
        expect(
          ex?.name['zh-TW'],
          `PATTERN_EXERCISES.${pattern} "${id}" lacks zh-TW name`,
        ).toBeTruthy();
      }
    }
  });

  it('every candidate belongs to PATTERN_EXERCISES[slot.pattern], exists in data/exercises/, and respects single-joint isolation purity', () => {
    const equipments: WizardEquipment[] = ['gym', 'dumbbell', 'bodyweight'];
    for (const { tpl } of parsed) {
      for (const eq of equipments) {
        const nonEmptySlots = tpl.slots.filter((s) => s.candidates[eq].length > 0);
        const minPlayable = eq === 'bodyweight' && NEW_TEMPLATE_IDS.has(tpl.id) ? 3 : 1;
        expect(
          nonEmptySlots.length,
          `${tpl.id} (${eq}) has fewer than ${minPlayable} playable slots`,
        ).toBeGreaterThanOrEqual(minPlayable);
      }
      for (const slot of tpl.slots) {
        const allowed = new Set(PATTERN_EXERCISES[slot.pattern]);
        expect(
          slot.candidates.gym.length,
          `${tpl.id} ${slot.pattern} (gym) must not be empty`,
        ).toBeGreaterThan(0);
        for (const eq of equipments) {
          for (const id of slot.candidates[eq]) {
            expect(
              allowed.has(id),
              `${tpl.id} ${slot.pattern} (${eq}) includes disallowed exercise "${id}"`,
            ).toBe(true);
            const ex = exerciseMap.get(id);
            expect(ex, `${tpl.id} references unknown exercise "${id}"`).toBeDefined();
            expect(id, 'jump squat must not appear in wizard templates').not.toBe('bw_jump_squat');
            if (STRICT_ISOLATION_PATTERNS.has(slot.pattern)) {
              expect(
                ex?.mechanic,
                `${tpl.id} ${slot.pattern} (${eq}) "${id}" must be a single-joint isolation exercise`,
              ).toBe('isolation');
            }
          }
        }
      }
    }
  });

  it('starts every day with a primary lift and keeps candidate #1 beginner-safe (never handstand push-up, nordic curl, or pull-up first)', () => {
    const unsafeFirst = new Set(BEGINNER_UNSAFE_FIRST);
    for (const { tpl } of parsed) {
      const first = tpl.slots[0]!;
      expect(first.role).toBe('primary');
      for (const eq of ['gym', 'dumbbell'] as const) {
        const firstId = first.candidates[eq][0]!;
        const firstEx = exerciseMap.get(firstId)!;
        expect(firstEx.mechanic, `${tpl.id} (${eq}) first exercise should be compound`).toBe(
          'compound',
        );
      }
      for (const slot of tpl.slots) {
        for (const eq of ['gym', 'dumbbell', 'bodyweight'] as const) {
          const defaultId = slot.candidates[eq][0];
          if (defaultId) {
            expect(
              unsafeFirst.has(defaultId),
              `${tpl.id} ${slot.pattern} (${eq}) puts beginner-unsafe "${defaultId}" first`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it('every lower-body / leg day includes non-empty squat and hinge for all equipment tiers within its first 4 slots', () => {
    for (const id of ['lower-A', 'lower-B', 'legs', 'legs-B'] as const) {
      const first4 = SPLIT_TEMPLATES[id].slots.slice(0, 4);
      const squat = first4.find((s) => s.pattern === 'squat');
      const hinge = first4.find((s) => s.pattern === 'hinge');
      expect(squat, `${id} missing squat in first 4 slots`).toBeDefined();
      expect(hinge, `${id} missing hinge in first 4 slots`).toBeDefined();
      for (const eq of ['gym', 'dumbbell', 'bodyweight'] as const) {
        expect(squat!.candidates[eq].length, `${id} squat (${eq}) empty`).toBeGreaterThan(0);
        expect(hinge!.candidates[eq].length, `${id} hinge (${eq}) empty`).toBeGreaterThan(0);
      }
    }
    const gluteFirst4 = SPLIT_TEMPLATES['lower-glute'].slots.slice(0, 4);
    const gluteHinge = gluteFirst4.find((s) => s.pattern === 'hinge');
    const gluteLunge = gluteFirst4.find((s) => s.pattern === 'lunge');
    expect(gluteHinge, 'lower-glute missing hinge in first 4 slots').toBeDefined();
    expect(gluteLunge, 'lower-glute missing lunge in first 4 slots').toBeDefined();
  });

  it('keeps push and pull slot counts balanced across full-body, upper, and PPL splits', () => {
    const pushPatterns = new Set([
      'horizontal_push',
      'vertical_push',
      'isolation_push',
      'isolation_chest',
      'triceps',
    ]);
    const pullPatterns = new Set(['horizontal_pull', 'vertical_pull', 'isolation_pull', 'biceps']);

    for (const id of ['full-body-A', 'full-body-B', 'full-body-C', 'upper-A', 'upper-B'] as const) {
      const slots = SPLIT_TEMPLATES[id].slots;
      const pushCount = slots.filter((s) => pushPatterns.has(s.pattern)).length;
      const pullCount = slots.filter((s) => pullPatterns.has(s.pattern)).length;
      expect(
        Math.abs(pushCount - pullCount),
        `${id} push=${pushCount} pull=${pullCount}`,
      ).toBeLessThanOrEqual(1);
    }

    expect(SPLIT_TEMPLATES.push.slots.length).toBe(SPLIT_TEMPLATES.pull.slots.length);
  });
});
