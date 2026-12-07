// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import * as RadixDialog from '@radix-ui/react-dialog';
import { useMemo, useState } from 'react';
import { exerciseName, searchExercises } from '../../domain/library';
import {
  cleanCustomExerciseName,
  type ExerciseMatch,
  type ImportMappingChoice,
} from '../../domain/text-import';
import { useI18n } from '../../i18n';
import type { PickerExercise } from '../exercises/library';

export interface ExerciseMappingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  externalName: string;
  match: ExerciseMatch;
  currentChoice: ImportMappingChoice;
  exercises: readonly PickerExercise[];
  byId: ReadonlyMap<string, PickerExercise>;
  onSelect: (choice: ImportMappingChoice) => void;
}

/** Bottom-sheet mapping picker matching Import.dc.html: search library, top candidates, create custom, or skip. */
export function ExerciseMappingSheet({
  open,
  onOpenChange,
  externalName,
  match,
  currentChoice,
  exercises,
  byId,
  onSelect,
}: ExerciseMappingSheetProps) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const cleanName = cleanCustomExerciseName(externalName);

  const trimmedQuery = query.trim();
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return searchExercises(exercises, trimmedQuery).slice(0, 30);
  }, [exercises, trimmedQuery]);

  const candidates = useMemo(() => {
    const seen = new Set<string>();
    const list: { exercise: PickerExercise; score: number }[] = [];
    if (match.status === 'remembered' && match.exerciseId) {
      const ex = byId.get(match.exerciseId);
      if (ex) {
        seen.add(ex.id);
        list.push({ exercise: ex, score: 1 });
      }
    }
    for (const c of match.candidates) {
      if (seen.has(c.exerciseId)) continue;
      const ex = byId.get(c.exerciseId);
      if (ex) {
        seen.add(ex.id);
        list.push({ exercise: ex, score: c.score });
      }
    }
    return list;
  }, [byId, match]);

  function pick(choice: ImportMappingChoice) {
    setQuery('');
    onSelect(choice);
    onOpenChange(false);
  }

  const optionClass = (selected: boolean) =>
    `flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
      selected
        ? 'border-2 border-[var(--accent)] bg-[var(--surface)] font-medium text-[var(--text)]'
        : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--inset)]'
    }`;

  return (
    <RadixDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('');
        onOpenChange(next);
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/55" />
        <RadixDialog.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[82dvh] flex-col gap-3 overflow-y-auto rounded-t-2xl border-t border-[var(--line2)] bg-[var(--bg)] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-[var(--text)] shadow-xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(34rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border">
          <div className="flex items-center justify-between gap-2">
            <RadixDialog.Title className="text-sm font-semibold text-[var(--text2)]">
              {t('textImport.sheet.title', { name: externalName })}
            </RadixDialog.Title>
            <RadixDialog.Close
              aria-label={t('common.close')}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-[var(--text2)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              ✕
            </RadixDialog.Close>
          </div>
          <RadixDialog.Description className="sr-only">
            {t('textImport.sub.preview')}
          </RadixDialog.Description>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('textImport.sheet.searchPlaceholder')}
            aria-label={t('textImport.sheet.searchPlaceholder')}
            className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          />

          {trimmedQuery ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-[var(--muted)]">
                {t('textImport.sheet.searchResults')}
              </p>
              {searchResults.length === 0 ? (
                <p className="py-2 text-sm text-[var(--muted)]">
                  {t('textImport.sheet.noMatches')}
                </p>
              ) : (
                <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                  {searchResults.map((ex) => {
                    const selected =
                      currentChoice.kind === 'exercise' && currentChoice.exerciseId === ex.id;
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => pick({ kind: 'exercise', exerciseId: ex.id })}
                        className={optionClass(selected)}
                      >
                        <span className="min-w-0 flex-1 truncate">{exerciseName(ex, locale)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            candidates.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-[var(--muted)]">
                  {t('textImport.sheet.suggestions')}
                </p>
                {candidates.map(({ exercise, score }) => {
                  const selected =
                    currentChoice.kind === 'exercise' && currentChoice.exerciseId === exercise.id;
                  return (
                    <button
                      key={exercise.id}
                      type="button"
                      onClick={() => pick({ kind: 'exercise', exerciseId: exercise.id })}
                      className={optionClass(selected)}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {exerciseName(exercise, locale)}
                      </span>
                      <span className="shrink-0 text-xs text-[var(--muted)] tabular-nums">
                        {Math.round(score * 100)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          )}

          <div className="flex flex-col gap-1.5 border-t border-[var(--line)] pt-2">
            <button
              type="button"
              onClick={() => pick({ kind: 'new' })}
              className={optionClass(currentChoice.kind === 'new')}
            >
              <span className="min-w-0 flex-1">
                {t('textImport.sheet.createCustom', { name: cleanName })}
              </span>
            </button>
            <button
              type="button"
              onClick={() => pick({ kind: 'skip' })}
              className={optionClass(currentChoice.kind === 'skip')}
            >
              <span className="min-w-0 flex-1">{t('textImport.sheet.skip')}</span>
            </button>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
