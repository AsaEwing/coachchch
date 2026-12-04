// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { positionLabel } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import { exportFileName } from '../../export/filename';
import type { ScheduleScope } from '../../export/schedule';
import { useI18n } from '../../i18n';
import { saveFile } from '../../storage/file-save';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, Select } from '../../ui/Field';
import { useScheduleContext } from './useScheduleContext';

export type ExportFormat = 'print' | 'image';
type ScopeKind = ScheduleScope['kind'];

/** Choose the range of a program to print (PDF) or save as a PNG (§8.1, §8.3). */
export function ProgramExportDialog({
  program,
  weekId,
  dayId,
  format,
  onOpenChange,
}: {
  program: Program;
  weekId: string | undefined;
  dayId: string | undefined;
  format: ExportFormat;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const ctx = useScheduleContext(program);
  // An image of a whole program is too long for a phone screen, so images are per week or day.
  const week = program.weeks.find((w) => w.id === weekId) ?? program.weeks[0];
  const day = week?.days.find((d) => d.id === dayId) ?? week?.days[0];
  const available = (k: ScopeKind) => k === 'program' || (k === 'week' ? !!week : !!day);
  const options = (
    format === 'image' ? (['day', 'week'] as const) : (['program', 'week', 'day'] as const)
  ).filter(available);
  const [chosen, setKind] = useState<ScopeKind | null>(null);
  // Start on the first range that exists (an empty week has no "this day").
  const kind = chosen ?? options[0] ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const scopeLabel = (k: ScopeKind) =>
    k === 'week' && week
      ? t('export.scope.weekN', { label: `W${week.index}` })
      : k === 'day' && week && day
        ? t('export.scope.dayN', {
            label: positionLabel({ weekIndex: week.index, dayIndex: day.index }),
          })
        : t(`export.scope.${k}`);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!kind || !available(kind)) return;
    if (format === 'print') {
      const target = kind === 'week' ? `/${week!.id}` : kind === 'day' ? `/${day!.id}` : '';
      onOpenChange(false);
      navigate(`/programs/${program.id}/print/${kind}${target}`);
      return;
    }
    if (!ctx) return;
    setBusy(true);
    setError('');
    try {
      const [{ scheduleToPng }, { buildSchedule }] = await Promise.all([
        import('../../export/canvas-schedule'),
        import('../../export/schedule'),
      ]);
      const scope: ScheduleScope =
        kind === 'week' ? { kind, weekId: week!.id } : { kind: 'day', dayId: day!.id };
      const blob = await scheduleToPng(buildSchedule(program, scope, ctx));
      const where =
        kind === 'week'
          ? `W${week!.index}`
          : positionLabel({ weekIndex: week!.index, dayIndex: day!.index });
      const outcome = await saveFile(blob, exportFileName([program.name, where], '.png'));
      if (outcome !== 'cancelled') onOpenChange(false);
    } catch {
      setError(t('export.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={format === 'print' ? t('export.print') : t('export.image')}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('export.scope')}>
          {(id) => (
            <Select
              id={id}
              value={kind ?? ''}
              disabled={!kind}
              onChange={(e) => setKind(e.target.value as ScopeKind)}
            >
              {options.map((k) => (
                <option key={k} value={k}>
                  {scopeLabel(k)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !kind || (format === 'image' && !ctx)}
          >
            {t('export.go')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
