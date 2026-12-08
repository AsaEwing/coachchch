// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { nextDay, positionLabel } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import type { Session } from '../../domain/schema/session';
import type { Settings } from '../../domain/schema/settings';
import type { Trainee } from '../../domain/schema/trainee';
import { startSession } from '../../domain/session-ops';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, Select, TextInput } from '../../ui/Field';
import { useEquipmentProfiles, useRepo } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { todayLocal } from '../trainees/draft';

const FREE = 'free';

/**
 * Start today's training: the next unfinished day is pre-selected, any day or
 * a free session can be chosen, and the date can be in the past (§5.4 LG-1, LG-10).
 */
export function StartSessionDialog({
  open,
  onOpenChange,
  trainee,
  programs,
  sessions,
  settings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trainee: Trainee;
  programs: Program[];
  sessions: Session[];
  settings: Settings;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const profiles = useEquipmentProfiles();
  const { byId } = useLibrary();
  const today = todayLocal();
  const [programId, setProgramId] = useState(programs[0]?.id ?? FREE);
  const program = programs.find((p) => p.id === programId) ?? null;
  const [dayId, setDayId] = useState(() =>
    program ? (nextDay(program, sessions)?.dayId ?? program.weeks[0]?.days[0]?.id ?? '') : '',
  );
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);

  function chooseProgram(id: string) {
    setProgramId(id);
    const p = programs.find((x) => x.id === id);
    setDayId(p ? (nextDay(p, sessions)?.dayId ?? p.weeks[0]?.days[0]?.id ?? '') : '');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !date || date > today) return;
    setBusy(true);
    const autoProgression = await repo.getAutoProgression();
    const draft = startSession(
      {
        trainee,
        date,
        now: new Date().toISOString(),
        history: sessions,
        settings,
        profiles,
        exercise: (id) => byId.get(id),
        autoProgression,
      },
      program,
      program ? dayId : null,
    );
    await repo.save('sessions', draft);
    onOpenChange(false);
    navigate(`/sessions/${draft.id}`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('session.start')}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('session.program')}>
          {(id) => (
            <Select id={id} value={programId} onChange={(e) => chooseProgram(e.target.value)}>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value={FREE}>{t('session.free')}</option>
            </Select>
          )}
        </Field>
        {program && (
          <Field label={t('session.day')}>
            {(id) => (
              <Select id={id} value={dayId} onChange={(e) => setDayId(e.target.value)}>
                {program.weeks.flatMap((w) =>
                  w.days.map((d) => (
                    <option key={d.id} value={d.id}>
                      {positionLabel({ weekIndex: w.index, dayIndex: d.index })}
                      {d.name ? ` ${d.name}` : ''}
                    </option>
                  )),
                )}
              </Select>
            )}
          </Field>
        )}
        <Field label={t('session.date')} hint={date < today ? t('session.backfill') : undefined}>
          {(id) => (
            <TextInput
              id={id}
              type="date"
              max={today}
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy || !date || date > today}>
            {t('session.startAction')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
