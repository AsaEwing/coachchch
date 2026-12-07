// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { exerciseName } from '../../domain/library';
import {
  cleanCustomExerciseName,
  type ImportMappingChoice,
  type ParsedWorkout,
  type ResolvedImportItem,
} from '../../domain/text-import';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import type { PickerExercise } from '../exercises/library';
import { ExerciseMappingSheet } from './ExerciseMappingSheet';
import { formatSetSummary, formatWorkoutWhen } from './format';

export interface PreviewStepProps {
  parsed: ParsedWorkout;
  resolvedDate: string;
  items: readonly ResolvedImportItem[];
  exercises: readonly PickerExercise[];
  byId: ReadonlyMap<string, PickerExercise>;
  onChangeChoice: (index: number, choice: ImportMappingChoice) => void;
  onNext: () => void;
}

/** Screen 2: Preview parsed workout metadata, confirm/override exercise mappings, and review unparsed lines. */
export function PreviewStep({
  parsed,
  resolvedDate,
  items,
  exercises,
  byId,
  onChangeChoice,
  onNext,
}: PreviewStepProps) {
  const { t, locale } = useI18n();
  const [sheetIndex, setSheetIndex] = useState<number | null>(null);

  const whenText = formatWorkoutWhen(parsed, resolvedDate, locale, t);
  const rows = parsed.exercises.map((ex, index) => {
    const item = items[index]!;
    const needsConfirm = !item.userChanged && item.match.status === 'guess';
    let statusLabel: string;
    if (item.userChanged) {
      statusLabel =
        item.choice.kind === 'skip'
          ? t('textImport.status.skip')
          : item.choice.kind === 'new'
            ? t('textImport.status.new')
            : t('textImport.status.selected');
    } else {
      statusLabel = t(`textImport.status.${item.match.status}`);
    }

    const cleanName = cleanCustomExerciseName(ex.externalName);
    let targetLabel: string;
    if (item.choice.kind === 'skip') {
      targetLabel = t('textImport.target.skip');
    } else if (item.choice.kind === 'new') {
      targetLabel = t('textImport.target.createCustom', { name: cleanName });
    } else {
      const targetEx = byId.get(item.choice.exerciseId);
      targetLabel = targetEx ? exerciseName(targetEx, locale) : item.choice.exerciseId;
    }

    return {
      index,
      ex,
      item,
      needsConfirm,
      statusLabel,
      targetLabel,
      summary: formatSetSummary(ex.sets, t),
    };
  });

  const matchedCount = rows.filter(
    (r) => !r.needsConfirm && r.item.choice.kind === 'exercise',
  ).length;
  const guessCount = rows.filter((r) => r.needsConfirm).length;
  const newCount = rows.filter((r) => r.item.choice.kind === 'new').length;
  const activeCount = rows.filter((r) => r.item.choice.kind !== 'skip').length;

  const activeSheet = sheetIndex !== null ? rows[sheetIndex] : undefined;

  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* Top workout summary card */}
      <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[var(--accent-dim)] px-2.5 py-0.5 text-xs font-medium text-[var(--text)]">
            {t(`textImport.source.${parsed.source}`)}
          </span>
          <h3 className="text-base font-bold text-[var(--text)]">
            {parsed.title || t('textImport.untitled')}
          </h3>
        </div>
        <p className="mt-1 text-xs text-[var(--muted)]">{whenText}</p>
      </section>

      {/* Counts bar */}
      <div className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
        <span>✓ {t('textImport.counts.matched', { n: matchedCount })}</span>
        <span className={guessCount > 0 ? 'font-medium text-[var(--warn)]' : ''}>
          ? {t('textImport.counts.guess', { n: guessCount })}
        </span>
        <span>＋ {t('textImport.counts.new', { n: newCount })}</span>
      </div>

      {/* Exercise mapping cards */}
      <div className="flex flex-col gap-2.5">
        {rows.map((r) => {
          const isSkip = r.item.choice.kind === 'skip';
          const isNew = r.item.choice.kind === 'new';
          const chipClass = isSkip
            ? 'bg-[var(--inset)] text-[var(--muted)]'
            : r.needsConfirm
              ? 'border border-[var(--warn)] bg-[var(--warn-dim)] text-[var(--text)]'
              : isNew
                ? 'border border-[var(--over)] bg-[var(--over-dim)] text-[var(--text)]'
                : 'bg-[var(--accent-dim)] text-[var(--text)]';

          return (
            <article
              key={`${r.index}-${r.ex.externalName}`}
              className={`rounded-xl border bg-[var(--surface)] p-3 ${
                r.needsConfirm ? 'border-[var(--warn)]' : 'border-[var(--line)]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="min-w-0 flex-1 text-sm font-semibold text-[var(--text)]">
                  {r.ex.externalName}
                </h4>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${chipClass}`}>
                  {r.statusLabel}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--muted)]">{r.summary}</p>
              <button
                type="button"
                onClick={() => setSheetIndex(r.index)}
                className="mt-2 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--inset)] px-3 text-left text-sm text-[var(--text)] transition-colors hover:border-[var(--line2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <span className="text-[var(--muted)]" aria-hidden="true">
                  →
                </span>
                <span
                  className={`min-w-0 flex-1 truncate ${
                    isSkip ? 'text-[var(--muted)] line-through' : ''
                  }`}
                >
                  {r.targetLabel}
                </span>
                <span className="text-[var(--muted)]" aria-hidden="true">
                  ▾
                </span>
              </button>
            </article>
          );
        })}
      </div>

      {/* Unparsed lines warning */}
      {parsed.unparsedLines.length > 0 && (
        <section
          role="status"
          className="rounded-xl border border-[var(--warn)] bg-[var(--warn-dim)] p-3 text-xs leading-relaxed text-[var(--text)]"
        >
          <p className="font-semibold">
            {t('textImport.unparsedTitle', { count: parsed.unparsedLines.length })}
          </p>
          <ul className="mt-1 flex flex-col gap-0.5 font-mono">
            {parsed.unparsedLines.map((line, i) => (
              <li key={`${i}-${line}`} className="break-all">
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs leading-relaxed text-[var(--muted)]">{t('textImport.rulesNote')}</p>

      <div className="pt-2">
        <Button
          variant="primary"
          disabled={activeCount === 0}
          onClick={onNext}
          className="min-h-12 w-full text-base"
        >
          {t('textImport.next')}
        </Button>
      </div>

      {activeSheet && (
        <ExerciseMappingSheet
          open={sheetIndex !== null}
          onOpenChange={(open) => {
            if (!open) setSheetIndex(null);
          }}
          externalName={activeSheet.ex.externalName}
          match={activeSheet.item.match}
          currentChoice={activeSheet.item.choice}
          exercises={exercises}
          byId={byId}
          onSelect={(choice) => onChangeChoice(activeSheet.index, choice)}
        />
      )}
    </div>
  );
}
