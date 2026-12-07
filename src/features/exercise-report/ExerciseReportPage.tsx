// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import {
  buildExerciseReport,
  type CustomExerciseOrigin,
  type ExerciseReportAliasInput,
  type ExerciseReportCustomInput,
  type ExerciseReportUnmatchedInput,
} from '../../domain/exercise-report';
import { exerciseName } from '../../domain/library';
import { CUSTOM_PREFIX } from '../../domain/schema/common';
import type { Equipment, Muscle } from '../../domain/schema/library';
import { useI18n } from '../../i18n';
import { equipmentKey, muscleKey } from '../../i18n/vocabulary';
import { useRepo } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { PickStep, type PickGroup } from './PickStep';
import { PreviewStep } from './PreviewStep';

const DEFAULT_REPO_URL = 'https://github.com/AsaEwing/coachchch';

type Step = 'pick' | 'preview';

export interface ExerciseReportPageProps {
  repoUrl?: string;
  copyText?: (text: string) => Promise<void>;
  openExternal?: (url: string) => void;
}

/** Two-step on-device exercise mapping / custom exercise / unmatched name reporter (v0.2.0). */
export function ExerciseReportPage({
  repoUrl = DEFAULT_REPO_URL,
  copyText,
  openExternal,
}: ExerciseReportPageProps = {}) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const { byId } = useLibrary();
  const [, navigate] = useLocation();

  const aliases = useLiveQuery(() => repo.list('importAliases'), [repo]);
  const customExercises = useLiveQuery(() => repo.list('customExercises'), [repo]);
  const unmatchedRecords = useLiveQuery(() => repo.getUnmatchedImportNames(), [repo]);
  const customOrigins = useLiveQuery(() => repo.getCustomExerciseOrigins(), [repo]);

  const [step, setStep] = useState<Step>('pick');
  const [deselected, setDeselected] = useState<ReadonlySet<string>>(() => new Set());

  const formatEquipment = (items: readonly string[]): string =>
    items
      .map((e) => {
        const key = equipmentKey(e as Equipment);
        const translated = t(key);
        return translated === key ? e : translated;
      })
      .join('、');

  const formatMuscles = (items: readonly string[]): string =>
    items
      .map((m) => {
        const key = muscleKey(m as Muscle);
        const translated = t(key);
        return translated === key ? m : translated;
      })
      .join('、');

  const aliasOriginByCustomId = useMemo(() => {
    const map = new Map<string, CustomExerciseOrigin>();
    for (const a of aliases ?? []) {
      if (a.exerciseId.startsWith(CUSTOM_PREFIX) && !map.has(a.exerciseId)) {
        map.set(a.exerciseId, a.source);
      }
    }
    return map;
  }, [aliases]);

  const aliasRows = useMemo(() => {
    return (aliases ?? []).map((a) => {
      const isCustom = a.exerciseId.startsWith(CUSTOM_PREFIX);
      const ex = byId.get(a.exerciseId);
      const targetName = ex ? exerciseName(ex, locale) : isCustom ? a.externalName : a.exerciseId;
      const input: ExerciseReportAliasInput = {
        source: a.source,
        externalName: a.externalName,
        exerciseId: a.exerciseId,
        targetName,
      };
      return {
        key: `alias:${a.id}`,
        main: `${a.externalName} → ${targetName}`,
        sub: isCustom ? t('exerciseReport.pick.customTargetTag') : a.exerciseId,
        tag: a.source === 'hevy' ? 'Hevy' : 'Gymwork',
        input,
      };
    });
  }, [aliases, byId, locale, t]);

  const customRows = useMemo(() => {
    const originMap = customOrigins ?? {};
    return (customExercises ?? []).map((ex) => {
      const name = exerciseName(ex, locale);
      const origin: CustomExerciseOrigin =
        originMap[ex.id] ?? aliasOriginByCustomId.get(ex.id) ?? 'manual';
      const eqLabel = formatEquipment(ex.equipment);
      const musLabel = formatMuscles(ex.primaryMuscles);
      const subParts = [eqLabel, musLabel].filter(Boolean);
      const originTag =
        origin === 'hevy'
          ? t('exerciseReport.pick.originHevy')
          : origin === 'gymwork'
            ? t('exerciseReport.pick.originGymwork')
            : t('exerciseReport.pick.originManual');
      const input: ExerciseReportCustomInput = {
        name,
        equipment: ex.equipment,
        equipmentLabel: eqLabel,
        muscles: ex.primaryMuscles,
        musclesLabel: musLabel,
        origin,
      };
      return {
        key: `custom:${ex.id}`,
        main: name,
        sub: subParts.join(' · '),
        tag: originTag,
        input,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customExercises, customOrigins, aliasOriginByCustomId, locale, t]);

  const unmatchedRows = useMemo(() => {
    return (unmatchedRecords ?? []).map((rec, idx) => {
      const input: ExerciseReportUnmatchedInput = {
        source: rec.source,
        name: rec.name,
      };
      return {
        key: `unmatched:${rec.source}:${rec.name}:${idx}`,
        main: rec.name,
        sub:
          rec.outcome === 'custom'
            ? t('exerciseReport.pick.outcomeCustom')
            : t('exerciseReport.pick.outcomeSkipped'),
        tag: rec.source === 'hevy' ? 'Hevy' : 'Gymwork',
        input,
      };
    });
  }, [unmatchedRecords, t]);

  const groups: PickGroup[] = useMemo(
    () => [
      {
        id: 'aliases',
        title: t('exerciseReport.pick.groupAliases'),
        hint: t('exerciseReport.pick.groupAliasesHint'),
        items: aliasRows,
      },
      {
        id: 'custom',
        title: t('exerciseReport.pick.groupCustom'),
        hint: t('exerciseReport.pick.groupCustomHint'),
        items: customRows,
      },
      {
        id: 'unmatched',
        title: t('exerciseReport.pick.groupUnmatched'),
        hint: t('exerciseReport.pick.groupUnmatchedHint'),
        items: unmatchedRows,
      },
    ],
    [aliasRows, customRows, unmatchedRows, t],
  );

  const selectedAliases = useMemo(
    () => aliasRows.filter((r) => !deselected.has(r.key)).map((r) => r.input),
    [aliasRows, deselected],
  );
  const selectedCustom = useMemo(
    () => customRows.filter((r) => !deselected.has(r.key)).map((r) => r.input),
    [customRows, deselected],
  );
  const selectedUnmatched = useMemo(
    () => unmatchedRows.filter((r) => !deselected.has(r.key)).map((r) => r.input),
    [unmatchedRows, deselected],
  );
  const selectedCount = selectedAliases.length + selectedCustom.length + selectedUnmatched.length;

  const report = useMemo(
    () =>
      buildExerciseReport(
        {
          aliases: selectedAliases,
          custom: selectedCustom,
          unmatched: selectedUnmatched,
        },
        {
          appVersion: __APP_VERSION__,
          appCommit: __APP_COMMIT__,
          locale,
        },
      ),
    [selectedAliases, selectedCustom, selectedUnmatched, locale],
  );

  if (
    aliases === undefined ||
    customExercises === undefined ||
    unmatchedRecords === undefined ||
    customOrigins === undefined
  ) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }

  function handleBack() {
    if (step === 'preview') setStep('pick');
    else navigate('/settings');
  }

  function handleToggleItem(key: string) {
    setDeselected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function handleToggleGroup(keys: string[], selectAll: boolean) {
    setDeselected((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (selectAll) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  }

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
          <h2 className="truncate text-lg font-bold text-[var(--text)]">
            {t(`exerciseReport.title.${step}`)}
          </h2>
          <p className="truncate text-xs text-[var(--muted)]">{t('exerciseReport.breadcrumb')}</p>
        </div>
      </div>

      {step === 'pick' ? (
        <PickStep
          groups={groups}
          deselected={deselected}
          selectedCount={selectedCount}
          onToggleItem={handleToggleItem}
          onToggleGroup={handleToggleGroup}
          onPreview={() => setStep('preview')}
        />
      ) : (
        <PreviewStep
          report={report}
          repoUrl={repoUrl}
          copyText={copyText}
          openExternal={openExternal}
        />
      )}
    </div>
  );
}
