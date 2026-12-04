// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { exerciseName } from '../../domain/library';
import type { Program } from '../../domain/schema/program';
import { resolveTargetLoad } from '../../domain/session-ops';
import type { ScheduleContext } from '../../export/schedule';
import { useI18n } from '../../i18n';
import { useEquipmentProfiles, useRepo, useStoredSettings } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { todayLocal } from '../trainees/draft';

/**
 * Everything a schedule export needs for one program, or undefined while
 * loading. %1RM targets are converted with the trainee's 1RM as of today.
 */
export function useScheduleContext(
  program: Program | null | undefined,
): ScheduleContext | undefined {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const profiles = useEquipmentProfiles();
  const { byId } = useLibrary();
  const traineeId = program?.traineeId ?? null;
  const data = useLiveQuery(async () => {
    if (!traineeId) return { traineeId, trainee: null, sessions: [] };
    const trainee = (await repo.get('trainees', traineeId)) ?? null;
    return { traineeId, trainee, sessions: trainee ? await repo.sessionsOf(trainee.id) : [] };
  }, [repo, traineeId]);
  // useLiveQuery keeps the previous result until the new query resolves: before the
  // program loads it answered for "no trainee", which must not be printed as final.
  if (!program || !settings || !data || data.traineeId !== traineeId) return undefined;
  const { trainee, sessions } = data;
  const today = todayLocal();
  const other = locale === 'zh-TW' ? 'en' : 'zh-TW';
  return {
    t,
    traineeName: trainee?.nickname ?? null,
    coachName: settings.mode === 'coach' ? settings.ownerName || null : null,
    date: today,
    names: (id) => {
      const e = byId.get(id);
      if (!e) return { name: id, altName: null };
      const name = exerciseName(e, locale);
      const alt = e.name[other];
      return { name, altName: alt && alt !== name ? alt : null };
    },
    pctLoad: (slot, set) =>
      trainee
        ? resolveTargetLoad(set, slot.exerciseId, slot.equipmentProfileId, {
            trainee,
            date: today,
            now: new Date().toISOString(),
            history: sessions,
            settings,
            profiles,
            exercise: (id) => byId.get(id),
          })
        : null,
  };
}
