// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Draws a schedule as a portrait image for phones and LINE (§8.3): 1080 px wide.
import type { Schedule, ScheduleGroup } from './schedule';

/** The parts of CanvasRenderingContext2D the renderer uses, so tests can pass a fake. */
export type DrawContext = Pick<
  CanvasRenderingContext2D,
  'font' | 'fillStyle' | 'textBaseline' | 'fillText' | 'fillRect' | 'measureText'
>;

export const IMAGE_WIDTH = 1080;
const PAD = 56;
const LABEL_X_OFFSET = 12;
const LABEL_WIDTH = 104;
const DAY_TITLE_STYLE: TextStyle = { size: 40, weight: 700 };
const DAY_BAND_PAD_Y = 18;
const FONT_STACK =
  'system-ui, -apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

const COLORS = {
  background: '#ffffff',
  text: '#0f172a',
  muted: '#475569',
  rule: '#cbd5e1',
  dayBand: '#e0f2fe',
  superset: '#0284c7',
};

interface TextStyle {
  size: number;
  weight?: number;
  color?: string;
}

const font = (s: TextStyle) => `${s.weight ?? 400} ${s.size}px ${FONT_STACK}`;

/**
 * Greedy line breaking that works for CJK (break anywhere) and Latin (prefer
 * spaces). Very long words are broken mid-word.
 */
export function wrapText(ctx: DrawContext, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    let lastSpace = -1;
    let wrapped = false;
    for (const ch of paragraph) {
      // A wrapped line never starts with a space.
      if (ch === ' ' && line === '' && wrapped) continue;
      const next = line + ch;
      if (line && ctx.measureText(next).width > maxWidth) {
        if (ch !== ' ' && lastSpace > 0) {
          lines.push(line.slice(0, lastSpace));
          line = line.slice(lastSpace + 1) + ch;
        } else {
          lines.push(line);
          line = ch === ' ' ? '' : ch;
        }
        lastSpace = -1;
        wrapped = true;
      } else {
        line = next;
      }
      if (ch === ' ') lastSpace = line.length - 1;
    }
    lines.push(line);
  }
  return lines;
}

const groupLine = (g: ScheduleGroup) =>
  [g.sets, g.load, g.effort, g.rest].filter(Boolean).join('  ·  ');

/**
 * Lay out and, when `draw` is true, paint the schedule. Returns the total
 * height, so callers measure once, size the canvas, then draw.
 */
export function renderSchedule(ctx: DrawContext, schedule: Schedule, draw: boolean): number {
  const inner = IMAGE_WIDTH - PAD * 2;
  let y = PAD;
  ctx.textBaseline = 'top';
  if (draw) {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, IMAGE_WIDTH, 100_000);
  }

  let lastTextBottom = y;
  const text = (value: string, x: number, width: number, style: TextStyle, gap = 0.35) => {
    ctx.font = font(style);
    const step = Math.round(style.size * (1 + gap));
    for (const line of wrapText(ctx, value, width)) {
      if (draw) {
        ctx.fillStyle = style.color ?? COLORS.text;
        ctx.fillText(line, x, y);
      }
      lastTextBottom = y + style.size;
      y += step;
    }
  };
  const rule = (height = 2, color = COLORS.rule) => {
    if (draw) {
      ctx.fillStyle = color;
      ctx.fillRect(PAD, y, inner, height);
    }
  };

  text(schedule.title, PAD, inner, { size: 52, weight: 700 });
  for (const line of schedule.meta) text(line, PAD, inner, { size: 30, color: COLORS.muted });
  y += 16;

  for (const day of schedule.days) {
    const bandTop = y;
    ctx.font = font(DAY_TITLE_STYLE);
    const titleLines = wrapText(ctx, day.title, inner);
    const titleStep = Math.round(DAY_TITLE_STYLE.size * 1.35);
    const bandHeight =
      DAY_BAND_PAD_Y * 2 + (titleLines.length - 1) * titleStep + DAY_TITLE_STYLE.size;
    if (draw) {
      ctx.fillStyle = COLORS.dayBand;
      ctx.fillRect(PAD - 16, bandTop, inner + 32, bandHeight);
    }
    y = bandTop + DAY_BAND_PAD_Y;
    for (const line of titleLines) {
      if (draw) {
        ctx.fillStyle = COLORS.text;
        ctx.fillText(line, PAD, y);
      }
      y += titleStep;
    }
    y = bandTop + bandHeight + 16;
    if (day.note) text(day.note, PAD, inner, { size: 28, color: COLORS.muted });
    if (day.rows.length === 0) text('—', PAD, inner, { size: 32, color: COLORS.muted });

    for (const row of day.rows) {
      const top = y;
      const x = PAD + LABEL_WIDTH;
      const width = inner - LABEL_WIDTH;
      if (draw) {
        ctx.font = font({ size: 34, weight: 700 });
        ctx.fillStyle = COLORS.superset;
        ctx.fillText(row.label, PAD + LABEL_X_OFFSET, y);
      }
      lastTextBottom = top + 34;
      text(row.name, x, width, { size: 36, weight: 700 }, 0.25);
      if (row.altName) text(row.altName, x, width, { size: 26, color: COLORS.muted }, 0.3);
      y += 6;
      for (const g of row.groups) text(groupLine(g), x, width, { size: 32 });
      if (row.note) text(row.note, x, width, { size: 28, color: COLORS.muted });
      if (draw && row.superset) {
        ctx.fillStyle = COLORS.superset;
        ctx.fillRect(PAD, top, 6, lastTextBottom - top);
      }
      y += 18;
      rule();
      y += 22;
    }
    y += 24;
  }
  return y + PAD - 24;
}

/** Render to a PNG blob in the browser (OffscreenCanvas is not on every iOS version). */
export async function scheduleToPng(schedule: Schedule, doc: Document = document): Promise<Blob> {
  const canvas = doc.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  canvas.width = IMAGE_WIDTH;
  canvas.height = renderSchedule(ctx, schedule, false);
  renderSchedule(ctx, schedule, true);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
  );
}
