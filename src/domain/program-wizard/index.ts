// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export {
  buildProgramFromWizard,
  buildWizardPreview,
  overrideKey,
  pickCandidate,
  type PreviewDay,
  type PreviewSlot,
} from './build';
export {
  canUsePct1RM,
  materializeSets,
  prescribeSlot,
  slotCountForDuration,
  type SlotPrescription,
} from './prescribe';
export {
  NEW_SPLIT_IDS,
  recommendSplits,
  type SplitOption,
  type SplitRecommendation,
} from './recommend';
export {
  SlotPattern,
  SlotRole,
  SplitDayId,
  SplitId,
  SplitTemplate,
  TemplateSlot,
  WizardAnswers,
  WizardDays,
  WizardDuration,
  WizardEquipment,
  WizardExperience,
  WizardGoal,
} from './schema';
export { BEGINNER_UNSAFE_FIRST, PATTERN_EXERCISES } from './patterns';
export { SPLIT_TEMPLATES, SPLIT_TEMPLATE_LIST } from './templates';
