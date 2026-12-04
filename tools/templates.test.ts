// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
// Validates all committed data/templates/*.json files against the exercise library (runs in CI via npm test).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SPLIT_TEMPLATE_LIST,
  SPLIT_TEMPLATES,
  SplitTemplate,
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

describe('data/templates', () => {
  const parsed = templateFiles.map((file) => ({
    file,
    tpl: SplitTemplate.parse(readJson(`data/templates/${file}`)),
  }));

  it('contains all 10 expected templates matching SPLIT_TEMPLATE_LIST and filenames', () => {
    expect(parsed).toHaveLength(10);
    expect(SPLIT_TEMPLATE_LIST).toHaveLength(10);
    for (const { file, tpl } of parsed) {
      expect(file).toBe(`${tpl.id}.json`);
      expect(SPLIT_TEMPLATES[tpl.id]).toEqual(tpl);
    }
  });

  it('every slot has >= 1 candidate for gym, dumbbell and bodyweight, and every ID exists in data/exercises/', () => {
    const equipments: WizardEquipment[] = ['gym', 'dumbbell', 'bodyweight'];
    for (const { tpl } of parsed) {
      for (const slot of tpl.slots) {
        for (const eq of equipments) {
          const list = slot.candidates[eq];
          expect(
            list.length,
            `${tpl.id} ${slot.pattern} (${eq}) has no candidates`,
          ).toBeGreaterThan(0);
          for (const id of list) {
            const ex = exerciseMap.get(id);
            expect(ex, `${tpl.id} references unknown exercise "${id}"`).toBeDefined();
            expect(
              ex?.name['zh-TW'],
              `${tpl.id} exercise "${id}" should have a zh-TW name`,
            ).toBeTruthy();
          }
        }
      }
    }
  });

  it('every day starts with a primary compound slot', () => {
    for (const { tpl } of parsed) {
      const first = tpl.slots[0]!;
      expect(first.role).toBe('primary');
      for (const eq of ['gym', 'dumbbell', 'bodyweight'] as const) {
        const firstEx = exerciseMap.get(first.candidates[eq][0]!)!;
        expect(firstEx.mechanic, `${tpl.id} (${eq}) first exercise should be compound`).toBe(
          'compound',
        );
      }
    }
  });

  it('every lower-body / leg day includes both squat and hinge within its first 4 slots', () => {
    for (const id of ['lower-A', 'lower-B', 'legs'] as const) {
      const first4Patterns = SPLIT_TEMPLATES[id].slots.slice(0, 4).map((s) => s.pattern);
      expect(first4Patterns).toContain('squat');
      expect(first4Patterns).toContain('hinge');
    }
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
