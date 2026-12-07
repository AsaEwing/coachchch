// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import type { ImportSource } from '../../domain/schema/import-alias';
import { resolveSoloTrainee } from '../../domain/solo-today';
import {
  buildTextImportPayload,
  detectSource,
  findDuplicate,
  matchExercise,
  parseWorkoutText,
  type ImportMappingChoice,
  type ResolvedImportItem,
} from '../../domain/text-import';
import { useI18n } from '../../i18n';
import type { Repository, SaveOutcome } from '../../storage';
import { downloadBackup } from '../app/backup';
import { useRepo, useStoredSettings } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { ConfirmStep } from './ConfirmStep';
import { todayLocalIso } from './format';
import { PasteStep } from './PasteStep';
import { PreviewStep } from './PreviewStep';

type Step = 'paste' | 'preview' | 'confirm';

export interface TextImportPageProps {
  /** Test seam for pre-import backup download; defaults to `downloadBackup`. */
  exportBackup?: (repo: Repository) => Promise<SaveOutcome>;
}

/** Three-step on-device text import flow for Hevy & Gymwork share text (v0.2.0). */
export function TextImportPage({ exportBackup = downloadBackup }: TextImportPageProps = {}) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const { exercises, byId } = useLibrary();
  const [, navigate] = useLocation();

  const trainees = useLiveQuery(() => repo.list('trainees'), [repo]);
  const storedSoloId = useLiveQuery(() => repo.getSoloTraineeId(), [repo]);
  const aliases = useLiveQuery(() => repo.list('importAliases'), [repo]);

  const [step, setStep] = useState<Step>('paste');
  const [text, setText] = useState('');
  const [manualSource, setManualSource] = useState<ImportSource | null>(null);
  const [overrides, setOverrides] = useState<Record<number, ImportMappingChoice>>({});
  const [coachTraineeId, setCoachTraineeId] = useState<string | null>(null);
  const [dupChoice, setDupChoice] = useState<'keep' | 'skip'>('keep');
  const [rememberAliases, setRememberAliases] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const mode = settings?.mode ?? 'coach';
  const soloTrainee = useMemo(
    () => (trainees ? resolveSoloTrainee(trainees, storedSoloId ?? null) : null),
    [trainees, storedSoloId],
  );
  const selectedTraineeId = mode === 'solo' ? (soloTrainee?.id ?? null) : coachTraineeId;

  const traineeSessions = useLiveQuery(
    async () => (selectedTraineeId ? repo.sessionsOf(selectedTraineeId) : []),
    [repo, selectedTraineeId],
  );

  const detectedSource = useMemo(() => detectSource(text), [text]);
  const parsed = useMemo(
    () => parseWorkoutText(text, detectedSource ? undefined : (manualSource ?? undefined)),
    [text, detectedSource, manualSource],
  );
  const resolvedDate = useMemo(() => parsed?.date ?? todayLocalIso(), [parsed?.date]);

  const items: ResolvedImportItem[] = useMemo(() => {
    if (!parsed) return [];
    const liveAliases = aliases ?? [];
    return parsed.exercises.map((ex, idx) => {
      const match = matchExercise(
        ex.externalName,
        ex.equipmentHint,
        exercises,
        liveAliases,
        parsed.source,
      );
      const override = overrides[idx];
      const defaultChoice: ImportMappingChoice = match.exerciseId
        ? { kind: 'exercise', exerciseId: match.exerciseId }
        : { kind: 'new' };
      return {
        externalName: ex.externalName,
        equipmentHint: ex.equipmentHint,
        match,
        choice: override ?? defaultChoice,
        userChanged: override !== undefined,
      };
    });
  }, [parsed, exercises, aliases, overrides]);

  const duplicate = useMemo(() => {
    if (!parsed || !traineeSessions) return null;
    return findDuplicate(traineeSessions, parsed, resolvedDate);
  }, [parsed, traineeSessions, resolvedDate]);

  if (!settings || trainees === undefined || aliases === undefined) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }

  function handleChangeText(next: string) {
    setText(next);
    setManualSource(null);
    setOverrides({});
    setError('');
  }

  function handleBack() {
    setError('');
    if (step === 'confirm') setStep('preview');
    else if (step === 'preview') setStep('paste');
    else navigate('/settings');
  }

  async function handleConfirmImport() {
    if (!parsed || !selectedTraineeId) return;
    setBusy(true);
    setError('');
    // Per core rule 5 & user decision: auto-download backup first; abort ONLY if generating/triggering download fails.
    try {
      await exportBackup(repo);
    } catch {
      setError(t('textImport.confirm.backupFailed'));
      setBusy(false);
      return;
    }

    try {
      const built = buildTextImportPayload({
        parsed,
        items,
        traineeId: selectedTraineeId,
        resolvedDate,
        locale,
        rememberAliases,
        existingAliases: aliases ?? [],
      });
      for (const ex of built.newCustomExercises) {
        await repo.save('customExercises', ex);
      }
      const savedSession = await repo.save('sessions', built.session);
      for (const alias of built.aliasesToSave) {
        await repo.save('importAliases', alias);
      }
      navigate(`/sessions/${savedSession.id}?imported=1`);
    } catch {
      setError(t('textImport.confirm.importFailed'));
      setBusy(false);
    }
  }

  const headTitle = t(`textImport.title.${step}`);
  const headSub = t(`textImport.sub.${step}`);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 pb-8">
      <div className="flex items-center gap-2 border-b border-[var(--line)] pb-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label={t('common.back')}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg text-[var(--text)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold text-[var(--text)]">{headTitle}</h2>
          <p className="truncate text-xs text-[var(--muted)]">{headSub}</p>
        </div>
      </div>

      {step === 'paste' && (
        <PasteStep
          text={text}
          onChangeText={handleChangeText}
          detectedSource={detectedSource}
          manualSource={manualSource}
          onPickManualSource={(src) => {
            setManualSource(src);
            setOverrides({});
          }}
          parsed={parsed}
          onNext={() => setStep('preview')}
        />
      )}

      {step === 'preview' && parsed && (
        <PreviewStep
          parsed={parsed}
          resolvedDate={resolvedDate}
          items={items}
          exercises={exercises}
          byId={byId}
          onChangeChoice={(index, choice) =>
            setOverrides((prev) => ({
              ...prev,
              [index]: choice,
            }))
          }
          onNext={() => {
            setDupChoice('keep');
            setStep('confirm');
          }}
        />
      )}

      {step === 'confirm' && parsed && (
        <ConfirmStep
          mode={mode}
          trainees={trainees}
          selectedTraineeId={selectedTraineeId}
          onSelectTrainee={(id) => {
            setCoachTraineeId(id);
            setDupChoice('keep');
          }}
          parsed={parsed}
          resolvedDate={resolvedDate}
          items={items}
          duplicate={duplicate}
          dupChoice={dupChoice}
          onChangeDupChoice={setDupChoice}
          rememberAliases={rememberAliases}
          onToggleRemember={() => setRememberAliases((v) => !v)}
          busy={busy}
          error={error}
          onConfirm={() => void handleConfirmImport()}
          onCancelSkip={() => navigate('/settings')}
        />
      )}
    </div>
  );
}
