// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { copyProgram, createProgram } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, NumberInput, Select, TextInput } from '../../ui/Field';
import { useRepo } from '../app/repo';

const clampInt = (v: number | null, min: number, max: number, fallback: number) =>
  v === null || !Number.isFinite(v) ? fallback : Math.min(max, Math.max(min, Math.round(v)));

/** Create a program for a trainee, or a template when traineeId is null (§5.3 PG-1, PG-11). */
export function NewProgramDialog({
  open,
  onOpenChange,
  traineeId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  traineeId: string | null;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const [mode, setMode] = useState<'choose' | 'blank'>('choose');
  const [name, setName] = useState('');
  const [weeks, setWeeks] = useState<number | null>(4);
  const [days, setDays] = useState<number | null>(3);
  const [startDate, setStartDate] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const draft = createProgram({
      name: name.trim(),
      weeks: clampInt(weeks, 1, 52, 4),
      daysPerWeek: clampInt(days, 1, 7, 3),
      startDate: traineeId && startDate ? startDate : null,
      traineeId,
      isTemplate: traineeId === null,
    });
    await repo.save('programs', draft);
    onOpenChange(false);
    navigate(`/programs/${draft.id}`);
  }

  function openWizard() {
    onOpenChange(false);
    navigate(traineeId ? `/trainees/${traineeId}/programs/wizard` : '/templates/wizard');
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        mode === 'choose'
          ? traineeId
            ? t('wizard.entry.title')
            : t('wizard.entry.templateTitle')
          : traineeId
            ? t('program.new')
            : t('template.new')
      }
    >
      {mode === 'choose' ? (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={openWizard}
            className="flex min-h-14 w-full flex-col gap-1 rounded-xl border border-sky-500 bg-slate-800 p-4 text-left hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <span className="font-semibold text-slate-100">{t('wizard.entry.useWizard')}</span>
            <span className="text-sm text-slate-300">{t('wizard.entry.useWizardDesc')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('blank')}
            className="flex min-h-14 w-full flex-col gap-1 rounded-xl border border-slate-700 bg-slate-800/70 p-4 text-left hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <span className="font-semibold text-slate-100">{t('wizard.entry.blank')}</span>
            <span className="text-sm text-slate-300">{t('wizard.entry.blankDesc')}</span>
          </button>
          <div className="flex justify-end">
            <Button onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label={t('program.name')}>
            {(id) => (
              <TextInput id={id} required value={name} onChange={(e) => setName(e.target.value)} />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('program.weeks')}>
              {(id) => <NumberInput id={id} value={weeks} onValueChange={setWeeks} />}
            </Field>
            <Field label={t('program.daysPerWeek')}>
              {(id) => <NumberInput id={id} value={days} onValueChange={setDays} />}
            </Field>
          </div>
          {traineeId && (
            <Field label={`${t('program.startDate')}（${t('common.optional')}）`}>
              {(id) => (
                <TextInput
                  id={id}
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              )}
            </Field>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setMode('choose')}>{t('wizard.back')}</Button>
            <Button type="submit" variant="primary" disabled={!name.trim()}>
              {t('common.create')}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/**
 * Copy a program to a trainee (§5.3 PG-2, PG-3): applying a template, or
 * copying a program to another trainee.
 */
export function CopyProgramDialog({
  open,
  onOpenChange,
  title,
  sources,
  targets,
  defaultSourceId,
  defaultTargetId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  sources: Program[];
  targets: { id: string; nickname: string }[];
  defaultSourceId?: string;
  defaultTargetId?: string;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const [sourceId, setSourceId] = useState(defaultSourceId ?? sources[0]?.id ?? '');
  const [targetId, setTargetId] = useState(defaultTargetId ?? targets[0]?.id ?? '');
  const source = sources.find((p) => p.id === sourceId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!source || !targetId) return;
    const copy = copyProgram(source, { traineeId: targetId, isTemplate: false });
    await repo.save('programs', copy);
    onOpenChange(false);
    navigate(`/programs/${copy.id}`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {sources.length > 1 && (
          <Field label={t('program.name')}>
            {(id) => (
              <Select id={id} value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                {sources.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {targets.length > 1 && (
          <Field label={t('program.copyTarget')}>
            {(id) => (
              <Select id={id} value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                {targets.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nickname}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={!source || !targetId}>
            {t('common.copy')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
