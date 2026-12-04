// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Merges data/exercises/*.json into public/library.json (generated, gitignored).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const DIR = 'data/exercises';
const exercises = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')));
writeFileSync('public/library.json', JSON.stringify({ exercises }));
console.log(`Wrote public/library.json (${exercises.length} exercises)`);
