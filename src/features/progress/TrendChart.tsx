// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  CategoryScale,
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { useEffect, useRef } from 'react';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip);

export interface ChartPoint {
  label: string;
  value: number | null;
  /** Drawn as a hollow point (§7.2 rule 2). */
  hollow: boolean;
  /** Drawn in the record colour (§7.3). */
  record: boolean;
}

const LINE = '#38bdf8';
const RECORD = '#fbbf24';
const GRID = 'rgba(148, 163, 184, 0.2)';
const TEXT = '#cbd5e1';

/** Line chart of one metric; loaded lazily so Chart.js stays out of the main bundle. */
export default function TrendChart({ points, label }: { points: ChartPoint[]; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const colors = points.map((p) => (p.record ? RECORD : LINE));
    const chart = new Chart(canvas.current, {
      type: 'line',
      data: {
        labels: points.map((p) => p.label),
        datasets: [
          {
            label,
            data: points.map((p) => p.value),
            borderColor: LINE,
            pointBorderColor: colors,
            pointBackgroundColor: points.map((p, i) => (p.hollow ? 'transparent' : colors[i])),
            pointRadius: points.map((p) => (p.record ? 6 : 4)),
            pointBorderWidth: 2,
            spanGaps: true,
            tension: 0.2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
          x: { ticks: { color: TEXT, maxRotation: 0, autoSkip: true }, grid: { color: GRID } },
          y: { ticks: { color: TEXT }, grid: { color: GRID } },
        },
        plugins: { tooltip: { intersect: false, mode: 'index' } },
      },
    });
    return () => chart.destroy();
  }, [points, label]);
  return (
    <div className="relative h-64 w-full">
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
