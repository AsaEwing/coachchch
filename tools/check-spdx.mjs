// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fails if any source file lacks the SPDX license header.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.jsonc', '.html']);
const SKIP = new Set([
  'node_modules',
  'dist',
  'dev-dist',
  'coverage',
  'playwright-report',
  'test-results',
  '.git',
  '.wrangler',
]);
const MARK = 'SPDX-License-Identifier: AGPL-3.0-or-later';

function walk(dir, deep) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (deep) out.push(...walk(p, true));
    } else if (EXTS.has(extname(name))) out.push(p);
  }
  return out;
}

const files = [...walk('.', false), ...['src', 'tools', 'tests'].flatMap((d) => walk(d, true))];
const missing = files.filter((f) => !readFileSync(f, 'utf8').slice(0, 300).includes(MARK));
if (missing.length) {
  console.error('Missing SPDX header:\n' + missing.map((f) => '  ' + f).join('\n'));
  process.exit(1);
}
console.log(`SPDX headers OK (${files.length} files)`);
