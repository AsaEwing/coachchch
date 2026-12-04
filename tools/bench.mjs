// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Standalone 100k-set stress benchmark (30 fictional trainees x 2 years, §12).
// Run via `npm run bench` (intentionally excluded from `npm test`).
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const TRAINEES = 30;
const SESSIONS_PER_TRAINEE = 209; // ~2 years at 2x/week
const EXERCISES = [
  { id: 'bb_back_squat', muscles: ['quadriceps'] },
  { id: 'bb_bench_press', muscles: ['chest'] },
  { id: 'db_bench_press', muscles: ['chest'] },
  { id: 'bb_deadlift', muscles: ['hamstrings'] },
];
const SETS_PER_EXERCISE = 4; // 30 * 209 * 4 * 4 = 100,320 sets

function addDaysIso(baseDate, offsetDays) {
  const d = new Date(baseDate.getTime() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function measure(label, fn) {
  const start = performance.now();
  const result = fn();
  const ms = performance.now() - start;
  return { label, ms, result };
}

const server = await createServer({
  configFile: false,
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
});

try {
  // Match browser CSP runtime (jitless Zod) before loading schema modules.
  await server.ssrLoadModule('/src/zod-csp.ts');
  const [
    { uuidv7 },
    { DEFAULT_SETTINGS },
    { CURRENT_SCHEMA_VERSION, SCHEMA_URL },
    { parseProjectFile },
    { mergeProjects },
    { trainedExercises, exerciseHistory, weeklyMuscleSets },
    { serialize },
  ] = await Promise.all([
    server.ssrLoadModule('/src/domain/ids.ts'),
    server.ssrLoadModule('/src/domain/schema/settings.ts'),
    server.ssrLoadModule('/src/domain/schema/project.ts'),
    server.ssrLoadModule('/src/domain/migrations/index.ts'),
    server.ssrLoadModule('/src/domain/merge.ts'),
    server.ssrLoadModule('/src/domain/progress.ts'),
    server.ssrLoadModule('/src/storage/project-io.ts'),
  ]);

  const startDate = new Date('2024-12-01T00:00:00Z');
  const nowIso = '2026-12-04T12:00:00.000Z';

  const gen = measure('generate dataset', () => {
    const trainees = [];
    const sessions = [];
    let totalSets = 0;

    for (let t = 0; t < TRAINEES; t++) {
      const traineeId = uuidv7();
      trainees.push({
        id: traineeId,
        createdAt: nowIso,
        updatedAt: nowIso,
        nickname: `虛構學員 ${String(t + 1).padStart(2, '0')}`,
        sex: t % 2 === 0 ? 'M' : 'F',
        birthYear: 1990 + (t % 15),
        heightCm: 165 + (t % 20),
        notes: '',
        archived: false,
        bodyMetrics: [
          {
            date: '2026-12-01',
            bodyweight: { value: 65 + (t % 20), unit: 'kg' },
            bodyFatPct: null,
          },
        ],
        manual1RM: [],
        equipmentOverrides: [],
      });

      for (let s = 0; s < SESSIONS_PER_TRAINEE; s++) {
        const date = addDaysIso(startDate, Math.floor(s * 3.5));
        const entries = EXERCISES.map((ex, eIdx) => {
          const sets = [];
          for (let k = 0; k < SETS_PER_EXERCISE; k++) {
            totalSets += 1;
            sets.push({
              id: uuidv7(),
              plannedSetId: null,
              type: 'working',
              target: null,
              actual: {
                reps: 8,
                load: { value: 60 + eIdx * 10 + (s % 10) * 2.5, unit: 'kg' },
                rpe: 8,
              },
              completed: true,
              completedAt: `${date}T19:${String(10 + eIdx * 10 + k).padStart(2, '0')}:00.000Z`,
              note: '',
            });
          }
          return {
            id: uuidv7(),
            slotId: null,
            exerciseId: ex.id,
            substitutedFrom: null,
            supersetGroup: null,
            equipmentProfileId: 'builtin:kg_barbell',
            sets,
          };
        });

        sessions.push({
          id: uuidv7(),
          createdAt: nowIso,
          updatedAt: nowIso,
          traineeId,
          programId: null,
          weekId: null,
          dayId: null,
          date,
          startedAt: `${date}T19:00:00.000Z`,
          endedAt: `${date}T20:00:00.000Z`,
          status: 'completed',
          bodyweight: null,
          note: '',
          entries,
        });
      }
    }

    const project = {
      $schema: SCHEMA_URL,
      format: 'coachchch',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      appVersion: '0.1.0',
      scope: 'project',
      exportedAt: nowIso,
      exportedBy: { mode: 'coach', name: '虛構教練' },
      settings: { ...DEFAULT_SETTINGS, ownerName: '虛構教練' },
      equipmentProfiles: [],
      customExercises: [],
      trainees,
      programs: [],
      sessions,
      meta: { lastExportAt: nowIso },
    };
    return { project, totalSets };
  });

  const { project, totalSets } = gen.result;

  const compactSer = measure('export serialize (.coachchch compact JSON)', () =>
    serialize(project),
  );
  const compactBytes = Buffer.byteLength(compactSer.result, 'utf8');
  const gzipBytes = gzipSync(Buffer.from(compactSer.result, 'utf8')).byteLength;
  const toMb = (b) => b / (1024 * 1024);

  const importParse = measure('import parse + Zod validate', () => {
    const parsed = parseProjectFile(JSON.parse(compactSer.result));
    if (!parsed.ok) throw new Error(`Validation failed: ${parsed.reason}`);
    return parsed.data;
  });

  const mergeRes = measure('merge identical project', () =>
    mergeProjects(project, importParse.result),
  );

  const targetTrainee = project.trainees[0];
  const targetSessions = project.sessions.filter((s) => s.traineeId === targetTrainee.id);
  const muscleMap = new Map(EXERCISES.map((e) => [e.id, e.muscles]));

  const progressCalc = measure('progress page (1 trainee, 209 sessions)', () => {
    const trained = trainedExercises(targetSessions, targetTrainee.id);
    const history = exerciseHistory(targetSessions, targetTrainee, 'bb_back_squat', 'load', {
      formula: 'epley',
      useRpe: true,
    });
    const muscles = weeklyMuscleSets(
      targetSessions,
      targetTrainee.id,
      (id) => muscleMap.get(id) ?? [],
      '2026-12-04',
    );
    return { trained: trained.length, points: history.length, muscles: muscles.rows.size };
  });

  const compactMb = toMb(compactBytes);
  const gzipMb = toMb(gzipBytes);

  console.log('=== coachchch 100k-set benchmark (§12) ===');
  console.log(
    `Dataset: ${TRAINEES} trainees, ${project.sessions.length} sessions, ${totalSets.toLocaleString()} sets`,
  );
  console.log(`File size (.coachchch compact JSON, §12 < 30 MB): ${compactMb.toFixed(2)} MB`);
  console.log(`File size (gzipped, planned 0.1.x):               ${gzipMb.toFixed(2)} MB`);
  console.log(`Export serialize: ${compactSer.ms.toFixed(1)} ms`);
  console.log(`Import JSON.parse + Zod validate: ${importParse.ms.toFixed(1)} ms`);
  console.log(`Merge (full dataset): ${mergeRes.ms.toFixed(1)} ms`);
  console.log(
    `Progress calc (1 trainee): ${progressCalc.ms.toFixed(1)} ms (${progressCalc.result.trained} exercises, ${progressCalc.result.points} trend points, ${progressCalc.result.muscles} muscles)`,
  );
  if (compactMb >= 30) {
    throw new Error(`Project file size ${compactMb.toFixed(2)} MB exceeds §12 limit of 30 MB`);
  }
} finally {
  await server.close();
}
