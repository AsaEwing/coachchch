// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';

// Disable Zod v4 JIT (`new Function`) before any schema module evaluates so strict
// `script-src 'self'` CSP never triggers eval violations (§12). Imported first in
// `src/main.tsx` and `src/test-setup.ts`.
z.config({ jitless: true });
