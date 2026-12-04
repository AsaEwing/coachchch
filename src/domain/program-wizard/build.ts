// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Build a wizard preview and materialize it into a standard ProgramDraft (no schema changes).
import { uuidv7 } from '../ids';
import { cloneWeek, type IdGen, type ProgramDraft } from '../program-ops';
import type { ProgramDay, ProgramWeek, Slot } from '../schema/program';
import {
  materializeSets,
  prescribeSlot,
  slotCountForDuration,
  type SlotPrescription,
} from './prescribe';
import type { SplitOption } from './recommend';
import type {
  SlotPattern,
  SlotRole,
  SplitDayId,
  TemplateSlot,
  WizardAnswers,
  WizardEquipment,
} from './schema';
import { SPLIT_TEMPLATES } from './templates';

export interface PreviewSlot {
  slotIndex: number;
  pattern: SlotPattern;
  role: SlotRole;
  exerciseId: string;
  candidates: readonly string[];
  prescription: SlotPrescription;
}

export interface PreviewDay {
  dayIndex: number;
  templateId: SplitDayId;
  dayName: string;
  slots: PreviewSlot[];
}

export function overrideKey(dayIndex: number, slotIndex: number): string {
  return `${dayIndex}:${slotIndex}`;
}

/** Pick the first equipment candidate not yet used on the same day; fall back to candidates[0]. */
export function pickCandidate(
  slot: TemplateSlot,
  equipment: WizardEquipment,
  usedInDay: ReadonlySet<string>,
): string {
  const list = slot.candidates[equipment];
  return list.find((id) => !usedInDay.has(id)) ?? list[0]!;
}

export function buildWizardPreview(args: {
  answers: WizardAnswers;
  split: SplitOption;
  locale: 'zh-TW' | 'en';
  usePct1RM?: boolean;
  isTimeExercise?: (exerciseId: string) => boolean;
  overrides?: Readonly<Record<string, string>>;
}): PreviewDay[] {
  const {
    answers,
    split,
    locale,
    usePct1RM = false,
    isTimeExercise = () => false,
    overrides = {},
  } = args;

  const counts = new Map<SplitDayId, number>();
  for (const id of split.days) counts.set(id, (counts.get(id) ?? 0) + 1);
  const seen = new Map<SplitDayId, number>();

  return split.days.map((templateId, dayIndex) => {
    const template = SPLIT_TEMPLATES[templateId];
    const occurrence = (seen.get(templateId) ?? 0) + 1;
    seen.set(templateId, occurrence);
    const baseName = template.name[locale];
    const dayName = counts.get(templateId)! > 1 ? `${baseName} ${occurrence}` : baseName;

    const availableSlots = template.slots.filter(
      (slot) => slot.candidates[answers.equipment].length > 0,
    );
    const slotCount = slotCountForDuration(answers.minutesPerSession, availableSlots.length);
    const chosenSlots = availableSlots.slice(0, slotCount);
    const usedInDay = new Set<string>();
    let firstCompoundAssigned = false;

    const slots: PreviewSlot[] = chosenSlots.map((slot, slotIndex) => {
      const candidates = slot.candidates[answers.equipment];
      const override = overrides[overrideKey(dayIndex, slotIndex)];
      const exerciseId =
        override && candidates.includes(override)
          ? override
          : pickCandidate(slot, answers.equipment, usedInDay);
      usedInDay.add(exerciseId);

      const isCompound = slot.role !== 'isolation';
      const isFirstCompound = isCompound && !firstCompoundAssigned;
      if (isFirstCompound) firstCompoundAssigned = true;

      const prescription = prescribeSlot({
        goal: answers.goal,
        experience: answers.experience,
        role: slot.role,
        isFirstCompound,
        usePct1RM,
        isTimeExercise: isTimeExercise(exerciseId),
      });

      return {
        slotIndex,
        pattern: slot.pattern,
        role: slot.role,
        exerciseId,
        candidates,
        prescription,
      };
    });

    return { dayIndex, templateId, dayName, slots };
  });
}

export function buildProgramFromWizard(
  args: {
    name: string;
    weeks: number;
    startDate?: string | null;
    traineeId: string | null;
    isTemplate?: boolean;
    preview: readonly PreviewDay[];
  },
  id: IdGen = uuidv7,
): ProgramDraft {
  const weekCount = Math.min(52, Math.max(1, Math.round(args.weeks)));
  const firstDays: ProgramDay[] = args.preview.map((day, dIdx) => ({
    id: id(),
    index: dIdx + 1,
    name: day.dayName,
    slots: day.slots.map((slot, sIdx): Slot => ({
      id: id(),
      order: sIdx + 1,
      exerciseId: slot.exerciseId,
      supersetGroup: null,
      equipmentProfileId: null,
      note: '',
      sets: materializeSets(slot.prescription, id),
    })),
  }));

  const week1: ProgramWeek = {
    id: id(),
    index: 1,
    note: '',
    days: firstDays,
  };

  const weeks: ProgramWeek[] = [week1];
  for (let w = 2; w <= weekCount; w++) {
    weeks.push({ ...cloneWeek(week1, id), index: w });
  }

  return {
    id: id(),
    traineeId: args.traineeId,
    isTemplate: args.isTemplate ?? args.traineeId === null,
    name: args.name,
    startDate: args.traineeId ? (args.startDate ?? null) : null,
    weeks,
  };
}
