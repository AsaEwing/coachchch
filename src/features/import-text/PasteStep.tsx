// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ImportSource } from '../../domain/schema/import-alias';
import type { ParsedWorkout } from '../../domain/text-import';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';

export interface PasteStepProps {
  text: string;
  onChangeText: (next: string) => void;
  detectedSource: ImportSource | null;
  manualSource: ImportSource | null;
  onPickManualSource: (source: ImportSource) => void;
  parsed: ParsedWorkout | null;
  onNext: () => void;
}

/** Screen 1: Paste shared workout text with live source detection and manual format fallback. */
export function PasteStep({
  text,
  onChangeText,
  detectedSource,
  manualSource,
  onPickManualSource,
  parsed,
  onNext,
}: PasteStepProps) {
  const { t } = useI18n();
  const hasText = text.trim().length > 0;
  const exerciseCount = parsed?.exercises.length ?? 0;
  const setCount = parsed?.exercises.reduce((sum, e) => sum + e.sets.length, 0) ?? 0;
  const canParse = exerciseCount > 0;
  const sourceLabel = parsed ? t(`textImport.source.${parsed.source}`) : '';

  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-sm leading-relaxed text-[var(--text2)]">
        {t('textImport.paste.instructions')}
      </p>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="text-import-input" className="text-sm font-medium text-[var(--text)]">
            {t('textImport.paste.placeholder')}
          </label>
          {hasText && (
            <Button variant="ghost" onClick={() => onChangeText('')}>
              {t('textImport.paste.clear')}
            </Button>
          )}
        </div>
        <textarea
          id="text-import-input"
          value={text}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={t('textImport.paste.placeholder')}
          rows={11}
          className="min-h-[15rem] w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        />
      </div>

      {hasText && detectedSource === null && (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
          <p className="text-xs text-[var(--text2)]">{t('textImport.paste.chooseFormat')}</p>
          <div className="flex gap-2">
            {(['hevy', 'gymwork'] as const).map((src) => {
              const active = manualSource === src;
              return (
                <button
                  key={src}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onPickManualSource(src)}
                  className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    active
                      ? 'bg-[var(--accent)] font-semibold text-[var(--on)]'
                      : 'border border-[var(--line)] bg-[var(--inset)] text-[var(--text)]'
                  }`}
                >
                  {t(`textImport.source.${src}`)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        role="status"
        className={`rounded-xl px-3 py-2.5 text-sm ${
          canParse
            ? 'border border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--text)]'
            : hasText
              ? 'border border-[var(--warn)] bg-[var(--warn-dim)] text-[var(--text)]'
              : 'text-[var(--muted)]'
        }`}
      >
        {!hasText
          ? t('textImport.paste.waiting')
          : canParse
            ? detectedSource
              ? t('textImport.paste.detected', {
                  source: sourceLabel,
                  exercises: exerciseCount,
                  sets: setCount,
                })
              : t('textImport.paste.manualPicked', {
                  source: sourceLabel,
                  exercises: exerciseCount,
                  sets: setCount,
                })
            : t('textImport.paste.unknown')}
      </div>

      <div className="pt-2">
        <Button
          variant="primary"
          disabled={!canParse}
          onClick={onNext}
          className="min-h-12 w-full text-base"
        >
          {t('textImport.paste.parseCta')}
        </Button>
      </div>
    </div>
  );
}
