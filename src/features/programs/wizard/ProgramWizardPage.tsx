// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useId, useMemo, useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { exerciseName } from '../../../domain/library';
import {
  buildProgramFromWizard,
  buildWizardPreview,
  canUsePct1RM,
  NEW_SPLIT_IDS,
  overrideKey,
  recommendSplits,
  SPLIT_TEMPLATES,
  type SlotPrescription,
  type SplitOption,
  type WizardDays,
  type WizardDuration,
  type WizardEquipment,
  type WizardExperience,
  type WizardGoal,
} from '../../../domain/program-wizard';
import { useI18n, type MessageKey } from '../../../i18n';
import { Button } from '../../../ui/Button';
import { Field, NumberInput, Select, TextInput } from '../../../ui/Field';
import { useRepo } from '../../app/repo';
import { useLibrary } from '../../exercises/library';

const TOTAL_STEPS = 7;
const DAYS_OPTIONS: readonly WizardDays[] = [2, 3, 4, 5, 6];
const DURATION_OPTIONS: readonly WizardDuration[] = [45, 60, 90];

const GOAL_KEYS: Record<WizardGoal, { title: MessageKey; desc: MessageKey }> = {
  hypertrophy: { title: 'wizard.q1.hypertrophy', desc: 'wizard.q1.hypertrophyDesc' },
  strength: { title: 'wizard.q1.strength', desc: 'wizard.q1.strengthDesc' },
  general: { title: 'wizard.q1.general', desc: 'wizard.q1.generalDesc' },
};

const EXPERIENCE_KEYS: Record<WizardExperience, { title: MessageKey; desc: MessageKey }> = {
  beginner: { title: 'wizard.q3.beginner', desc: 'wizard.q3.beginnerDesc' },
  intermediate: { title: 'wizard.q3.intermediate', desc: 'wizard.q3.intermediateDesc' },
  advanced: { title: 'wizard.q3.advanced', desc: 'wizard.q3.advancedDesc' },
};

const EQUIPMENT_KEYS: Record<WizardEquipment, { title: MessageKey; desc: MessageKey }> = {
  gym: { title: 'wizard.q4.gym', desc: 'wizard.q4.gymDesc' },
  dumbbell: { title: 'wizard.q4.dumbbell', desc: 'wizard.q4.dumbbellDesc' },
  bodyweight: { title: 'wizard.q4.bodyweight', desc: 'wizard.q4.bodyweightDesc' },
};

const DURATION_KEYS: Record<WizardDuration, MessageKey> = {
  45: 'wizard.q5.45',
  60: 'wizard.q5.60',
  90: 'wizard.q5.90',
};

const clampInt = (v: number | null, min: number, max: number, fallback: number) =>
  v === null || !Number.isFinite(v) ? fallback : Math.min(max, Math.max(min, Math.round(v)));

function OptionCard({
  selected,
  title,
  description,
  badge,
  onClick,
}: {
  selected: boolean;
  title: string;
  description?: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-14 w-full flex-col gap-1 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
        selected
          ? 'border-sky-500 bg-slate-800 ring-2 ring-sky-500/60'
          : 'border-slate-700 bg-slate-800/70 hover:bg-slate-800'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-100">{title}</span>
        {badge && (
          <span className="rounded bg-sky-500 px-2 py-0.5 text-xs font-semibold text-slate-950">
            {badge}
          </span>
        )}
      </div>
      {description && <span className="text-sm text-slate-300">{description}</span>}
    </button>
  );
}

function formatPrescriptionSummary(
  rx: SlotPrescription,
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): string {
  const parts: string[] = [];
  if (rx.warmupSets > 0) {
    parts.push(t('wizard.preview.warmup', { n: rx.warmupSets }));
  }
  if (rx.reps) {
    parts.push(
      t('wizard.preview.setsReps', {
        sets: rx.workingSets,
        min: rx.reps.min,
        max: rx.reps.max,
      }),
    );
  } else if (rx.durationSec !== null) {
    parts.push(
      t('wizard.preview.setsTime', {
        sets: rx.workingSets,
        sec: rx.durationSec,
      }),
    );
  }
  if (rx.pct1RM !== null) {
    parts.push(`${rx.pct1RM}% 1RM`);
  }
  if (rx.rpe !== null) {
    parts.push(`RPE ${rx.rpe}`);
  } else if (rx.rir !== null) {
    parts.push(`RIR ${rx.rir}`);
  }
  parts.push(t('wizard.preview.rest', { sec: rx.restSec }));
  return parts.join(' · ');
}

/**
 * Offline, rule-based Program Wizard (§5.3 PG-11).
 * Creates a standard ProgramDraft for a trainee, or a template when traineeId is null.
 */
export function ProgramWizardPage({ traineeId }: { traineeId: string | null }) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const library = useLibrary();
  const [, navigate] = useLocation();

  const pctId = useId();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<WizardGoal | null>(null);
  const [daysPerWeek, setDaysPerWeek] = useState<WizardDays | null>(null);
  const [experience, setExperience] = useState<WizardExperience | null>(null);
  const [equipment, setEquipment] = useState<WizardEquipment | null>(null);
  const [minutesPerSession, setMinutesPerSession] = useState<WizardDuration>(60);
  const [selectedSplitId, setSelectedSplitId] = useState<SplitOption['id'] | null>(null);
  const [expandedSplitId, setExpandedSplitId] = useState<SplitOption['id'] | null>(null);

  const [customName, setCustomName] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<number | null>(8);
  const [startDate, setStartDate] = useState('');
  const [usePct1RM, setUsePct1RM] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const recommendation = useMemo(
    () => (daysPerWeek && experience ? recommendSplits(daysPerWeek, experience) : null),
    [daysPerWeek, experience],
  );

  const selectedSplit: SplitOption | null = recommendation
    ? (recommendation.options.find((o) => o.id === selectedSplitId) ?? recommendation.recommended)
    : null;

  const pctEligible = goal !== null && experience !== null && canUsePct1RM(goal, experience);
  const effectiveUsePct1RM = pctEligible && usePct1RM;

  const preview = useMemo(() => {
    if (!goal || !daysPerWeek || !experience || !equipment || !selectedSplit) return [];
    return buildWizardPreview({
      answers: { goal, daysPerWeek, experience, equipment, minutesPerSession },
      split: selectedSplit,
      locale,
      usePct1RM: effectiveUsePct1RM,
      isTimeExercise: (id) => library.byId.get(id)?.loadType === 'time',
      overrides,
    });
  }, [
    goal,
    daysPerWeek,
    experience,
    equipment,
    minutesPerSession,
    selectedSplit,
    locale,
    effectiveUsePct1RM,
    library.byId,
    overrides,
  ]);

  const defaultProgramName =
    goal && selectedSplit
      ? t('wizard.preview.defaultName', {
          goal: t(GOAL_KEYS[goal].title),
          split: t(`wizard.split.${selectedSplit.id}` as MessageKey),
        })
      : '';
  const programName = customName ?? defaultProgramName;

  const canAdvance =
    (step === 0 && goal !== null) ||
    (step === 1 && daysPerWeek !== null) ||
    (step === 2 && experience !== null) ||
    (step === 3 && equipment !== null) ||
    step === 4 ||
    (step === 5 && selectedSplit !== null);

  function goBack() {
    if (step === 0) {
      navigate(traineeId ? `/trainees/${traineeId}` : '/templates');
      return;
    }
    setStep((s) => Math.max(0, s - 1));
  }

  function goNext() {
    if (!canAdvance) return;
    setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  }

  function labelForExercise(id: string): string {
    const ex = library.byId.get(id);
    return ex ? exerciseName(ex, locale) : id;
  }

  function splitDaysSummary(option: SplitOption): string {
    return option.days.map((id) => SPLIT_TEMPLATES[id].name[locale]).join(' · ');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!programName.trim() || preview.length === 0 || saving) return;
    setSaving(true);
    try {
      const draft = buildProgramFromWizard({
        name: programName.trim(),
        weeks: clampInt(weeks, 1, 52, 8),
        startDate: traineeId && startDate ? startDate : null,
        traineeId,
        isTemplate: traineeId === null,
        preview,
      });
      await repo.save('programs', draft);
      navigate(`/programs/${draft.id}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t('wizard.title')}</h2>
        <span className="rounded-lg bg-slate-800 px-3 py-1 text-sm font-medium text-slate-300">
          {t('wizard.stepCounter', { current: step + 1, total: TOTAL_STEPS })}
        </span>
      </div>

      {step === 0 && (
        <section aria-labelledby="wizard-q1" className="flex flex-col gap-3">
          <h3 id="wizard-q1" className="text-lg font-medium">
            {t('wizard.q1.title')}
          </h3>
          {(['hypertrophy', 'strength', 'general'] as const).map((g) => (
            <OptionCard
              key={g}
              selected={goal === g}
              title={t(GOAL_KEYS[g].title)}
              description={t(GOAL_KEYS[g].desc)}
              onClick={() => setGoal(g)}
            />
          ))}
        </section>
      )}

      {step === 1 && (
        <section aria-labelledby="wizard-q2" className="flex flex-col gap-3">
          <h3 id="wizard-q2" className="text-lg font-medium">
            {t('wizard.q2.title')}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DAYS_OPTIONS.map((d) => (
              <OptionCard
                key={d}
                selected={daysPerWeek === d}
                title={t('wizard.q2.days', { n: d })}
                onClick={() => {
                  setDaysPerWeek(d);
                  setSelectedSplitId(null);
                }}
              />
            ))}
          </div>
        </section>
      )}

      {step === 2 && (
        <section aria-labelledby="wizard-q3" className="flex flex-col gap-3">
          <h3 id="wizard-q3" className="text-lg font-medium">
            {t('wizard.q3.title')}
          </h3>
          {(['beginner', 'intermediate', 'advanced'] as const).map((exp) => (
            <OptionCard
              key={exp}
              selected={experience === exp}
              title={t(EXPERIENCE_KEYS[exp].title)}
              description={t(EXPERIENCE_KEYS[exp].desc)}
              onClick={() => {
                setExperience(exp);
                setSelectedSplitId(null);
                if (exp === 'beginner') setUsePct1RM(false);
              }}
            />
          ))}
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="wizard-q4" className="flex flex-col gap-3">
          <h3 id="wizard-q4" className="text-lg font-medium">
            {t('wizard.q4.title')}
          </h3>
          {(['gym', 'dumbbell', 'bodyweight'] as const).map((eq) => (
            <OptionCard
              key={eq}
              selected={equipment === eq}
              title={t(EQUIPMENT_KEYS[eq].title)}
              description={t(EQUIPMENT_KEYS[eq].desc)}
              onClick={() => {
                setEquipment(eq);
                setOverrides({});
              }}
            />
          ))}
        </section>
      )}

      {step === 4 && (
        <section aria-labelledby="wizard-q5" className="flex flex-col gap-3">
          <h3 id="wizard-q5" className="text-lg font-medium">
            {t('wizard.q5.title')}
          </h3>
          <p className="text-sm text-slate-300">{t('wizard.q5.hint')}</p>
          {DURATION_OPTIONS.map((m) => (
            <OptionCard
              key={m}
              selected={minutesPerSession === m}
              title={t(DURATION_KEYS[m])}
              onClick={() => setMinutesPerSession(m)}
            />
          ))}
        </section>
      )}

      {step === 5 &&
        recommendation &&
        selectedSplit &&
        goal &&
        daysPerWeek &&
        experience &&
        equipment && (
          <section aria-labelledby="wizard-split" className="flex flex-col gap-3">
            <div>
              <h3 id="wizard-split" className="text-lg font-medium">
                {t('wizard.split.title')}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--muted)]">{t('wizard.split.expandHint')}</p>
            </div>
            {recommendation.options.map((opt) => {
              const isSelected = selectedSplit.id === opt.id;
              const isRecommended = opt.id === recommendation.recommended.id;
              const isNew = NEW_SPLIT_IDS.has(opt.id);
              const isExpanded = expandedSplitId === opt.id;
              const dayDetails = isExpanded
                ? buildWizardPreview({
                    answers: { goal, daysPerWeek, experience, equipment, minutesPerSession },
                    split: opt,
                    locale,
                    usePct1RM: effectiveUsePct1RM,
                    isTimeExercise: (id) => library.byId.get(id)?.loadType === 'time',
                  })
                : null;
              const sep = locale === 'zh-TW' ? '、' : ', ';

              return (
                <div
                  key={opt.id}
                  className={`rounded-xl bg-[var(--surface)] transition-colors ${
                    isSelected ? 'border-2 border-[var(--accent)]' : 'border border-[var(--line)]'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-expanded={isExpanded}
                    onClick={() => {
                      if (selectedSplit.id !== opt.id) {
                        setSelectedSplitId(opt.id);
                        setOverrides({});
                      }
                      setExpandedSplitId((cur) => (cur === opt.id ? null : opt.id));
                    }}
                    className="flex min-h-16 w-full flex-col gap-1 rounded-xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[var(--text)]">
                        {t(`wizard.split.${opt.id}` as MessageKey)}
                      </span>
                      {isNew && (
                        <span className="rounded-full border border-[var(--warn)] bg-[var(--warn-dim)] px-2 py-0.5 text-xs font-bold text-[var(--text)]">
                          {t('wizard.split.new')}
                        </span>
                      )}
                      {isRecommended && (
                        <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-bold text-[var(--on)]">
                          {t('wizard.split.recommended')}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[var(--muted)]">{splitDaysSummary(opt)}</span>
                    <span className="text-xs text-[var(--text2)]">
                      {t(`wizard.splitDesc.${opt.id}` as MessageKey)}
                    </span>
                  </button>

                  {dayDetails && (
                    <div className="flex flex-col gap-2 px-3 pb-3">
                      {dayDetails.map((d) => (
                        <div
                          key={d.dayIndex}
                          className="rounded-lg bg-[var(--inset)] px-3 py-2 text-xs"
                        >
                          <div className="font-semibold text-[var(--text)]">
                            {t('program.day', { n: d.dayIndex + 1 })} · {d.dayName}
                          </div>
                          <p className="mt-0.5 leading-relaxed text-[var(--text2)]">
                            {d.slots.map((s) => labelForExercise(s.exerciseId)).join(sep)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

      {step === 6 && selectedSplit && (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <h3 className="text-lg font-medium">{t('wizard.preview.title')}</h3>

          <div
            role="note"
            className="rounded-xl border border-amber-300/60 bg-slate-800 px-4 py-3 text-sm text-amber-200"
          >
            {t('wizard.preview.disclaimer')}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('program.name')}>
              {(id) => (
                <TextInput
                  id={id}
                  required
                  value={programName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
              )}
            </Field>
            <Field label={t('program.weeks')}>
              {(id) => <NumberInput id={id} value={weeks} onValueChange={setWeeks} />}
            </Field>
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
          </div>

          {pctEligible && (
            <div className="flex min-h-11 items-start gap-3 rounded-xl border border-slate-700 bg-slate-800/70 p-3">
              <input
                id={pctId}
                type="checkbox"
                checked={usePct1RM}
                onChange={(e) => setUsePct1RM(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 accent-sky-500"
              />
              <label htmlFor={pctId} className="flex cursor-pointer flex-col gap-0.5">
                <span className="font-medium text-slate-100">{t('wizard.preview.usePct1RM')}</span>
                <span className="text-sm text-slate-300">{t('wizard.preview.usePct1RMHint')}</span>
              </label>
            </div>
          )}
          {goal === 'strength' && experience === 'beginner' && (
            <p className="text-sm text-slate-300">{t('wizard.preview.beginnerRpeNote')}</p>
          )}

          <div className="flex flex-col gap-4">
            {preview.map((day) => (
              <section
                key={day.dayIndex}
                className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-800/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-slate-100">
                    {t('program.day', { n: day.dayIndex + 1 })}：{day.dayName}
                  </h4>
                  <span className="text-sm text-slate-300">
                    {t('wizard.preview.dayCount', { n: day.slots.length })}
                  </span>
                </div>
                <ol className="flex flex-col gap-2">
                  {day.slots.map((slot) => {
                    const key = overrideKey(day.dayIndex, slot.slotIndex);
                    return (
                      <li
                        key={key}
                        className="flex flex-col gap-1.5 rounded-lg bg-slate-900/70 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {slot.candidates.length > 1 ? (
                            <Select
                              aria-label={`${day.dayName} #${slot.slotIndex + 1} ${t('wizard.preview.exerciseSelect')}`}
                              value={slot.exerciseId}
                              onChange={(e) =>
                                setOverrides((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              className="max-w-full flex-1"
                            >
                              {slot.candidates.map((cid) => (
                                <option key={cid} value={cid}>
                                  {labelForExercise(cid)}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <span className="font-medium text-slate-100">
                              {labelForExercise(slot.exerciseId)}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-300">
                          {formatPrescriptionSummary(slot.prescription, t)}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <Button onClick={goBack}>{t('wizard.back')}</Button>
            <Button type="submit" variant="primary" disabled={!programName.trim() || saving}>
              {t('wizard.create')}
            </Button>
          </div>
        </form>
      )}

      {step < TOTAL_STEPS - 1 && (
        <div className="flex flex-wrap justify-between gap-2 pt-2">
          <Button onClick={goBack}>{t('wizard.back')}</Button>
          <Button variant="primary" disabled={!canAdvance} onClick={goNext}>
            {t('wizard.next')}
          </Button>
        </div>
      )}
    </div>
  );
}
