// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
