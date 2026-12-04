// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { ProgramExportDialog, type ExportFormat } from '../export/ProgramExportDialog';
import { Link, useLocation } from 'wouter';
import {
  addDay,
  addWeek,
  applyBulkRest,
  copyDay,
  copyProgram,
  copyWeek,
  removeDay,
  removeWeek,
  updateDay,
  updateWeek,
} from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import type { Settings } from '../../domain/schema/settings';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { Field, Select, TextInput } from '../../ui/Field';
import { Menu } from '../../ui/Menu';
import { useEquipmentProfiles, useRepo, useStoredSettings } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { todayLocal } from '../trainees/draft';
import { DayEditor } from './DayEditor';
import { CopyProgramDialog } from './NewProgramDialog';

const BULK_REST_PRESETS = [60, 90, 120, 180] as const;

export function ProgramEditor({ programId }: { programId: string }) {
  const { t } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const program = useLiveQuery(
    async () => (await repo.get('programs', programId)) ?? null,
    [repo, programId],
  );
  if (program === undefined || !settings) {
    return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  }
  if (program === null) return <p className="p-4 text-slate-400">{t('program.notFound')}</p>;
  return <Editor key={program.id} initial={program} settings={settings} />;
}

function tabClass(active: boolean) {
  return `inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-3 text-sm ${active ? 'bg-sky-500 font-semibold text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`;
}

/** Weeks → days → exercises → sets (§5.3). Every change is saved immediately. */
function Editor({ initial, settings }: { initial: Program; settings: Settings }) {
  const { t } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const profiles = useEquipmentProfiles();
  const { byId } = useLibrary();
  const [program, setProgram] = useState<Program>(initial);
  const [weekId, setWeekId] = useState(initial.weeks[0]?.id ?? '');
  const [dayId, setDayId] = useState(initial.weeks[0]?.days[0]?.id ?? '');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<null | 'copyTo' | 'delete' | 'copyDay' | 'bulkRest'>(null);
  const [copyDayTarget, setCopyDayTarget] = useState('');
  const [bulkRestSec, setBulkRestSec] = useState(90);
  const [bulkRestScope, setBulkRestScope] = useState<'day' | 'program'>('day');
  const [bulkRestIso, setBulkRestIso] = useState(true);
  const [exportFormat, setExportFormat] = useState<ExportFormat | null>(null);

  const trainee = useLiveQuery(
    async () =>
      program.traineeId ? ((await repo.get('trainees', program.traineeId)) ?? null) : null,
    [repo, program.traineeId],
  );
  const sessions = useLiveQuery(
    () => (program.traineeId ? repo.sessionsOf(program.traineeId) : Promise.resolve([])),
    [repo, program.traineeId],
  );
  const trainees = useLiveQuery(() => repo.list('trainees'), [repo]) ?? [];

  const week = program.weeks.find((w) => w.id === weekId) ?? program.weeks[0];
  const day = week?.days.find((d) => d.id === dayId) ?? week?.days[0];

  // Always build the next version from the latest one, never from a render-time
  // snapshot: a quick type-then-tap must not overwrite what was just typed.
  const latest = useRef(program);
  function update(fn: (p: Program) => Program): Program {
    const next = fn(latest.current);
    latest.current = next;
    setProgram(next);
    void repo.save('programs', next);
    return next;
  }

  function selectWeek(id: string) {
    setWeekId(id);
    setDayId(program.weeks.find((w) => w.id === id)?.days[0]?.id ?? '');
  }

  async function saveAsTemplate() {
    await repo.save('programs', copyProgram(program, { traineeId: null, isTemplate: true }));
    setNotice(t('program.savedAsTemplate'));
  }

  async function deleteProgram() {
    await repo.remove('programs', program.id);
    navigate(program.traineeId ? `/trainees/${program.traineeId}` : '/templates');
  }

  const backHref = program.traineeId ? `/trainees/${program.traineeId}` : '/templates';

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          ← {program.isTemplate ? t('nav.templates') : (trainee?.nickname ?? t('common.back'))}
        </Link>
        {program.isTemplate && (
          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-200">
            {t('program.template')}
          </span>
        )}
        <span className="mr-auto" />
        <Menu
          label={t('common.more')}
          items={[
            { label: t('export.print'), onSelect: () => setExportFormat('print') },
            { label: t('export.image'), onSelect: () => setExportFormat('image') },
            ...(program.isTemplate
              ? []
              : [{ label: t('program.saveAsTemplate'), onSelect: () => void saveAsTemplate() }]),
            {
              label: program.isTemplate ? t('template.apply') : t('program.copyTo'),
              disabled: trainees.length === 0,
              onSelect: () => setDialog('copyTo'),
            },
            { label: t('program.delete'), danger: true, onSelect: () => setDialog('delete') },
          ]}
        />
      </div>
      {notice && (
        <p role="status" className="text-sm text-emerald-300">
          {notice}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label={t('program.name')}>
          {(id) => (
            <TextInput
              id={id}
              value={program.name}
              onChange={(e) =>
                e.target.value.trim() && update((p) => ({ ...p, name: e.target.value }))
              }
            />
          )}
        </Field>
        {!program.isTemplate && (
          <Field label={t('program.startDate')}>
            {(id) => (
              <TextInput
                id={id}
                type="date"
                value={program.startDate ?? ''}
                onChange={(e) => update((p) => ({ ...p, startDate: e.target.value || null }))}
              />
            )}
          </Field>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          <div role="tablist" aria-label={t('program.weeks')} className="flex shrink-0 gap-1">
            {program.weeks.map((w) => (
              <button
                key={w.id}
                type="button"
                role="tab"
                aria-selected={w.id === week?.id}
                className={tabClass(w.id === week?.id)}
                onClick={() => selectWeek(w.id)}
              >
                {t('program.week', { n: w.index })}
              </button>
            ))}
          </div>
          <Button
            variant="ghost"
            className="shrink-0"
            aria-label={t('program.addWeek')}
            onClick={() => {
              const next = update((p) => addWeek(p));
              setWeekId(next.weeks.at(-1)!.id);
              setDayId(next.weeks.at(-1)!.days[0]?.id ?? '');
            }}
          >
            ＋
          </Button>
        </div>
        {week && (
          <div className="flex items-center gap-2">
            <TextInput
              aria-label={t('program.weekNote')}
              placeholder={t('program.weekNote')}
              value={week.note}
              onChange={(e) =>
                update((p) => updateWeek(p, week.id, (w) => ({ ...w, note: e.target.value })))
              }
            />
            <Menu
              label={`${t('common.more')}：${t('program.week', { n: week.index })}`}
              items={[
                {
                  label: t('program.copyWeek'),
                  onSelect: () => update((p) => copyWeek(p, week.id)),
                },
                {
                  label: t('program.deleteWeek'),
                  danger: true,
                  disabled: program.weeks.length <= 1,
                  onSelect: () => {
                    const next = update((p) => removeWeek(p, week.id));
                    setWeekId(next.weeks[0]!.id);
                    setDayId(next.weeks[0]!.days[0]?.id ?? '');
                  },
                },
              ]}
            />
          </div>
        )}
      </div>

      {week && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            <div
              role="tablist"
              aria-label={t('program.daysPerWeek')}
              className="flex shrink-0 gap-1"
            >
              {week.days.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  aria-selected={d.id === day?.id}
                  className={tabClass(d.id === day?.id)}
                  onClick={() => setDayId(d.id)}
                >
                  {d.name ? `D${d.index} ${d.name}` : t('program.day', { n: d.index })}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              className="shrink-0"
              aria-label={t('program.addDay')}
              onClick={() => {
                const next = update((p) => addDay(p, week.id));
                setDayId(next.weeks.find((w) => w.id === week.id)!.days.at(-1)!.id);
              }}
            >
              ＋
            </Button>
            <Button
              variant="secondary"
              className="ml-auto shrink-0"
              onClick={() => {
                setBulkRestSec(90);
                setBulkRestScope('day');
                setBulkRestIso(true);
                setDialog('bulkRest');
              }}
            >
              {t('program.bulkRest')}
            </Button>
          </div>
          {day && (
            <>
              <div className="flex items-center gap-2">
                <TextInput
                  aria-label={t('program.dayName')}
                  placeholder={t('program.dayName')}
                  value={day.name}
                  onChange={(e) =>
                    update((p) => updateDay(p, day.id, (d) => ({ ...d, name: e.target.value })))
                  }
                />
                <Menu
                  label={`${t('common.more')}：${t('program.day', { n: day.index })}`}
                  items={[
                    {
                      label: t('program.copyDay'),
                      onSelect: () => {
                        setCopyDayTarget(week.id);
                        setDialog('copyDay');
                      },
                    },
                    {
                      label: t('program.deleteDay'),
                      danger: true,
                      disabled: week.days.length <= 1,
                      onSelect: () => {
                        const next = update((p) => removeDay(p, day.id));
                        setDayId(next.weeks.find((w) => w.id === week.id)!.days[0]!.id);
                      },
                    },
                  ]}
                />
              </div>
              <DayEditor
                key={day.id}
                day={day}
                profiles={profiles}
                pctContext={{
                  trainee: trainee ?? null,
                  sessions: sessions ?? [],
                  settings,
                  profiles,
                  today: todayLocal(),
                }}
                onChange={(fn) => update((p) => updateDay(p, day.id, fn))}
              />
            </>
          )}
        </div>
      )}

      {dialog === 'copyTo' && (
        <CopyProgramDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          title={program.isTemplate ? t('template.apply') : t('program.copyTo')}
          sources={[program]}
          targets={trainees.filter((x) => !x.archived)}
        />
      )}
      {dialog === 'copyDay' && day && (
        <Dialog open onOpenChange={(open) => !open && setDialog(null)} title={t('program.copyDay')}>
          <Field label={t('program.copyDayTo')}>
            {(id) => (
              <Select
                id={id}
                value={copyDayTarget}
                onChange={(e) => setCopyDayTarget(e.target.value)}
              >
                {program.weeks.map((w) => (
                  <option key={w.id} value={w.id}>
                    {t('program.week', { n: w.index })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDialog(null)}>{t('common.cancel')}</Button>
            <Button
              variant="primary"
              onClick={() => {
                update((p) => copyDay(p, day.id, copyDayTarget));
                setDialog(null);
              }}
            >
              {t('common.copy')}
            </Button>
          </div>
        </Dialog>
      )}
      {dialog === 'bulkRest' && day && (
        <Dialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          title={t('program.bulkRestTitle')}
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-4 gap-2">
              {BULK_REST_PRESETS.map((sec) => (
                <Button
                  key={sec}
                  variant={bulkRestSec === sec ? 'primary' : 'secondary'}
                  aria-pressed={bulkRestSec === sec}
                  onClick={() => setBulkRestSec(sec)}
                >
                  {sec}s
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={bulkRestScope === 'day' ? 'primary' : 'secondary'}
                aria-pressed={bulkRestScope === 'day'}
                onClick={() => setBulkRestScope('day')}
              >
                {t('program.bulkRestScopeDay')}
              </Button>
              <Button
                variant={bulkRestScope === 'program' ? 'primary' : 'secondary'}
                aria-pressed={bulkRestScope === 'program'}
                onClick={() => setBulkRestScope('program')}
              >
                {t('program.bulkRestScopeProgram')}
              </Button>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm text-slate-200">
              <input
                type="checkbox"
                className="size-5 accent-sky-400"
                checked={bulkRestIso}
                onChange={(e) => setBulkRestIso(e.target.checked)}
              />
              {t('program.bulkRestIso')}
            </label>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setDialog(null)}>{t('common.cancel')}</Button>
              <Button
                variant="primary"
                onClick={() => {
                  update((p) =>
                    applyBulkRest(p, {
                      restSec: bulkRestSec,
                      scope: bulkRestScope,
                      dayId: day.id,
                      isolationRestSec: bulkRestIso ? 60 : null,
                      isIsolation: (exId) => byId.get(exId)?.mechanic === 'isolation',
                    }),
                  );
                  setDialog(null);
                }}
              >
                {t('program.bulkRestApply', {
                  scope:
                    bulkRestScope === 'day'
                      ? t('program.bulkRestScopeDay')
                      : t('program.bulkRestScopeProgram'),
                })}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t('program.deleteTitle')}
        description={t('program.deleteBody')}
        confirmLabel={t('common.delete')}
        onConfirm={() => void deleteProgram()}
      />
      {exportFormat && (
        <ProgramExportDialog
          program={program}
          weekId={week?.id}
          dayId={day?.id}
          format={exportFormat}
          onOpenChange={(open) => !open && setExportFormat(null)}
        />
      )}
    </div>
  );
}
