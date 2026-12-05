// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { MuscleGroup } from '../../domain/schema/muscle';
import { useI18n } from '../../i18n';

const SILHOUETTE =
  'M50,4 C44,4 41,9 41,15 C41,21 44,25 46,27 L46,29 C40,30 33,31 28,33 C22,35 19,40 18,46 L15,66 C13,74 12,82 12,90 L11,102 C10,105 12,107 14,106 L16,104 L18,92 C20,84 22,76 23,68 L25,56 L27,62 C28,72 29,82 31,92 C30,98 30,104 31,110 L32,132 C32,144 33,154 34,160 C33,170 34,182 36,192 L36,196 L46,196 L46,190 C46,178 45,168 46,158 C47,148 48,130 48,116 L50,112 Z';

interface MusclePath {
  group: MuscleGroup;
  d: string;
}

const FRONT_PATHS: readonly MusclePath[] = [
  {
    group: 'shoulders',
    d: 'M28,33 C23,35 19,40 18,47 C21,48 25,46 27,43 C29,40 32,37 35,35 C33,33 30,33 28,33 Z',
  },
  {
    group: 'chest',
    d: 'M49,35 C44,34 38,34 35,35 C31,38 28,42 28,46 C31,51 38,53 44,52 C47,51 49,49 49,46 Z',
  },
  {
    group: 'biceps',
    d: 'M19,49 C21,47 25,46 26,48 C27,54 26,60 24,66 C22,67 20,66 19,64 C18,59 18,54 19,49 Z',
  },
  {
    group: 'forearms',
    d: 'M18,68 C20,67 23,68 23,70 C22,78 20,88 17,98 C15,98 13,97 13,96 C13,87 15,77 18,68 Z',
  },
  {
    group: 'abdominals',
    d: 'M33,56 C36,60 40,62 42,62 L42,86 C38,84 35,80 33,76 Z',
  },
  {
    group: 'quadriceps',
    d: 'M33,110 C36,108 41,108 44,111 C45,124 45,138 44,152 C41,154 38,154 36,152 C33,140 32,124 33,110 Z',
  },
  {
    group: 'adductors',
    d: 'M45,112 C47,113 49,115 49,118 C48,126 47,134 46,140 C45,130 45,121 45,112 Z',
  },
  {
    group: 'calves',
    d: 'M36,162 C38,160 41,160 43,163 C44,172 43,182 41,190 C39,190 38,189 37,188 C35,180 35,170 36,162 Z',
  },
];

const FRONT_ABS_RECTS = [
  { y: 55, h: 10 },
  { y: 67, h: 10 },
  { y: 79, h: 12 },
] as const;

const BACK_PATHS: readonly MusclePath[] = [
  { group: 'traps', d: 'M50,24 C47,27 44,30 36,33 C40,36 44,40 47,48 L50,60 Z' },
  {
    group: 'shoulders',
    d: 'M28,33 C23,35 19,40 18,47 C22,47 26,45 29,42 C31,39 33,36 35,34 Z',
  },
  {
    group: 'back',
    d: 'M36,35 C41,39 45,45 48,58 L49,72 C44,72 39,70 35,66 C32,60 30,52 30,44 C31,40 33,37 36,35 Z',
  },
  { group: 'lower_back', d: 'M44,74 L49,74 L49,92 L43,92 C42,86 42,80 44,74 Z' },
  {
    group: 'triceps',
    d: 'M19,49 C21,46 25,46 27,48 C28,54 27,60 25,66 C23,67 20,66 19,64 C18,59 18,54 19,49 Z',
  },
  {
    group: 'forearms',
    d: 'M18,68 C20,67 23,68 23,70 C22,78 20,88 17,98 C15,98 13,97 13,96 C13,87 15,77 18,68 Z',
  },
  { group: 'abductors', d: 'M33,94 C36,92 40,92 42,95 C40,98 36,100 32,101 C32,98 32,96 33,94 Z' },
  {
    group: 'glutes',
    d: 'M32,102 C36,99 42,97 48,99 C49,105 49,111 47,116 C42,118 36,117 33,114 C31,110 31,106 32,102 Z',
  },
  {
    group: 'hamstrings',
    d: 'M34,119 C37,117 43,117 46,119 C46,132 45,144 43,154 C40,155 37,155 35,153 C33,142 33,130 34,119 Z',
  },
  {
    group: 'calves',
    d: 'M35,160 C38,157 43,157 45,160 C46,168 45,176 42,182 C40,183 38,183 37,181 C34,175 34,167 35,160 Z',
  },
];

function HalfFigure({
  paths,
  selected,
  includeAbsRects = false,
  mirrored = false,
}: {
  paths: readonly MusclePath[];
  selected: MuscleGroup;
  includeAbsRects?: boolean;
  mirrored?: boolean;
}) {
  const fillFor = (g: MuscleGroup) => (g === selected ? 'var(--accent)' : 'var(--muscle)');
  return (
    <g transform={mirrored ? 'translate(100 0) scale(-1 1)' : undefined}>
      <path d={SILHOUETTE} fill="var(--line)" />
      {paths.map((p, i) => (
        <path
          key={`${p.group}-${i}`}
          d={p.d}
          fill={fillFor(p.group)}
          stroke="var(--surface)"
          strokeWidth={0.7}
        />
      ))}
      {includeAbsRects &&
        FRONT_ABS_RECTS.map((r) => (
          <rect
            key={r.y}
            x={44}
            y={r.y}
            width={5}
            height={r.h}
            rx={2}
            fill={fillFor('abdominals')}
            stroke="var(--surface)"
            strokeWidth={0.7}
          />
        ))}
    </g>
  );
}

/** Front & back mirrored anatomy SVG highlighting the selected muscle group (M12 A5). */
export function BodyDiagram({ selected }: { selected: MuscleGroup }) {
  const { t } = useI18n();
  return (
    <div className="flex justify-center gap-4">
      <div className="flex flex-col items-center gap-1">
        <svg
          role="img"
          aria-label={t('analysis.frontAria')}
          className="h-56 w-28 sm:h-64 sm:w-32"
          viewBox="0 0 100 200"
        >
          <HalfFigure paths={FRONT_PATHS} selected={selected} includeAbsRects />
          <HalfFigure paths={FRONT_PATHS} selected={selected} includeAbsRects mirrored />
        </svg>
        <span className="text-xs text-[var(--muted)]">{t('analysis.frontView')}</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <svg
          role="img"
          aria-label={t('analysis.backAria')}
          className="h-56 w-28 sm:h-64 sm:w-32"
          viewBox="0 0 100 200"
        >
          <HalfFigure paths={BACK_PATHS} selected={selected} />
          <HalfFigure paths={BACK_PATHS} selected={selected} mirrored />
        </svg>
        <span className="text-xs text-[var(--muted)]">{t('analysis.backView')}</span>
      </div>
    </div>
  );
}
