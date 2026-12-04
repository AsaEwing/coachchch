// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import {
  linkWithNext,
  moveItem,
  newSlot,
  normalizeSlots,
  slotLabels,
  unlinkFromNext,
} from '../../domain/program-ops';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { ProgramDay, Slot } from '../../domain/schema/program';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { useLibrary, type PickerExercise } from '../exercises/library';
import { pctPreviewFor, type PctContext } from './pct';
import { SlotCard } from './SlotCard';

/** The exercises of one training day: order, supersets and sets (§5.3). */
export function DayEditor({
  day,
  profiles,
  pctContext,
  onChange,
}: {
  day: ProgramDay;
  profiles: readonly EquipmentProfile[];
  pctContext: PctContext;
  onChange: (fn: (day: ProgramDay) => ProgramDay) => void;
}) {
  const { t } = useI18n();
  const { byId } = useLibrary();
  // null: closed; 'add': append; otherwise the id of the slot being replaced.
  const [picking, setPicking] = useState<null | 'add' | string>(null);
  const labels = slotLabels(day.slots);
  const setSlots = (fn: (slots: Slot[]) => Slot[]) =>
    onChange((d) => ({ ...d, slots: normalizeSlots(fn(d.slots)) }));

  function onPick(exercise: PickerExercise) {
    if (picking === 'add') {
      setSlots((slots) => [...slots, newSlot(slots.length + 1, exercise.id)]);
    } else if (picking) {
      setSlots((slots) =>
        slots.map((s) =>
          s.id === picking ? { ...s, exerciseId: exercise.id, equipmentProfileId: null } : s,
        ),
      );
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {day.slots.length === 0 && <p className="text-slate-400">{t('program.noSlots')}</p>}
      <ol className="flex flex-col gap-3">
        {day.slots.map((slot, i) => {
          const next = day.slots[i + 1];
          const linked = slot.supersetGroup !== null && next?.supersetGroup === slot.supersetGroup;
          const exercise = byId.get(slot.exerciseId);
          return (
            <SlotCard
              key={slot.id}
              slot={slot}
              label={labels.get(slot.id) ?? ''}
              exercise={exercise}
              profiles={profiles}
              inSupersetWithNext={linked}
              pctPreview={(pct) => pctPreviewFor(pctContext, slot, exercise, pct)}
              onChange={(fn) =>
                setSlots((slots) => slots.map((s) => (s.id === slot.id ? fn(s) : s)))
              }
              menu={[
                {
                  label: t('common.moveUp'),
                  disabled: i === 0,
                  onSelect: () => setSlots((slots) => moveItem(slots, slot.id, -1)),
                },
                {
                  label: t('common.moveDown'),
                  disabled: !next,
                  onSelect: () => setSlots((slots) => moveItem(slots, slot.id, 1)),
                },
                linked
                  ? {
                      label: t('slot.unlinkNext'),
                      onSelect: () => setSlots((slots) => unlinkFromNext(slots, slot.id)),
                    }
                  : {
                      label: t('slot.linkNext'),
                      disabled: !next,
                      onSelect: () => setSlots((slots) => linkWithNext(slots, slot.id)),
                    },
                { label: t('slot.replace'), onSelect: () => setPicking(slot.id) },
                {
                  label: t('slot.remove'),
                  danger: true,
                  onSelect: () => setSlots((slots) => slots.filter((s) => s.id !== slot.id)),
                },
              ]}
            />
          );
        })}
      </ol>
      <Button variant="primary" onClick={() => setPicking('add')}>
        ＋ {t('program.addExercise')}
      </Button>
      {picking !== null && (
        <ExercisePicker open onOpenChange={(open) => !open && setPicking(null)} onPick={onPick} />
      )}
    </div>
  );
}
