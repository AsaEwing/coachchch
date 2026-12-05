// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { uuidv7 } from '../../domain/ids';
import { createProgram } from '../../domain/program-ops';
import { DEFAULT_SETTINGS, type AppMode } from '../../domain/schema/settings';
import { PALETTE_IDS, PALETTES } from '../../domain/theme-palettes';
import { upsertBodyweight } from '../../domain/trainee-ops';
import type { WeightUnit } from '../../domain/units';
import { setDeviceLocale, useI18n, type Locale } from '../../i18n';
import { usePwa } from '../../pwa/context';
import type { ThemePreference } from '../../pwa/theme';
import { Button } from '../../ui/Button';
import { Field, NumberInput, TextInput } from '../../ui/Field';
import { newTraineeDraft, todayLocal } from '../trainees/draft';
import { useRepo } from './repo';

type ProgramChoice = 'wizard' | 'blank' | 'later';

/**
 * First-launch onboarding (M13 §A):
 * Single screen covering language, theme palette + mode, usage mode, and name,
 * with an optional Advanced step for weight unit, bodyweight, and initial program.
 */
export function Onboarding() {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const pwa = usePwa();
  const [location, navigate] = useLocation();

  const [step, setStep] = useState<'main' | 'advanced'>('main');
  const [mode, setMode] = useState<AppMode>('solo');
  const [customName, setCustomName] = useState<string | null>(null);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [bodyweight, setBodyweight] = useState<number | null>(null);
  const [programChoice, setProgramChoice] = useState<ProgramChoice>('wizard');
  const [busy, setBusy] = useState(false);

  // Preserve PR #6 fix: clear any stale URL (e.g. /trainees/<old-id> after site-data clear).
  useEffect(() => {
    if (location !== '/') {
      navigate('/', { replace: true });
    }
  }, [location, navigate]);

  const defaultName = mode === 'solo' ? t('onboarding.defaultSelfName') : '';
  const nameValue = customName !== null ? customName : defaultName;
  const trimmed = nameValue.trim();
  const canSubmit = !busy && (mode === 'coach' || trimmed !== '');

  function selectLanguage(next: Locale) {
    setDeviceLocale(next);
  }

  function selectMode(next: AppMode) {
    setMode(next);
    // Reset untouched default name when switching between solo ("我"/"Me") and coach (empty).
    if (customName === null) return;
    if (customName === '' || customName === '我' || customName === 'Me') {
      setCustomName(null);
    }
  }

  async function finish(useAdvanced: boolean) {
    if (!canSubmit) return;
    setBusy(true);
    let targetPath = '/';
    let selfId: string | null = null;

    if (mode === 'solo') {
      const existing = await repo.list('trainees');
      const current = existing.find((x) => !x.archived) ?? existing[0];
      let draft = current
        ? { ...current, nickname: trimmed }
        : { ...newTraineeDraft(uuidv7()), nickname: trimmed };
      if (useAdvanced && bodyweight !== null && bodyweight > 0) {
        draft = upsertBodyweight(draft, todayLocal(), { value: bodyweight, unit });
      }
      const self = await repo.save('trainees', draft);
      selfId = self.id;
      await repo.setSoloTraineeId(self.id);

      if (useAdvanced && programChoice === 'wizard') {
        targetPath = `/trainees/${self.id}/programs/wizard`;
      } else if (useAdvanced && programChoice === 'blank') {
        const blank = await repo.save(
          'programs',
          createProgram({
            name: t('program.new'),
            weeks: 4,
            daysPerWeek: 3,
            traineeId: self.id,
          }),
        );
        targetPath = `/programs/${blank.id}`;
      }
    }

    await repo.saveSettings({
      ...DEFAULT_SETTINGS,
      locale,
      displayUnit: useAdvanced ? unit : DEFAULT_SETTINGS.displayUnit,
      mode,
      ...(trimmed ? { ownerName: trimmed } : {}),
    });
    if (selfId) {
      await repo.setSoloTraineeId(selfId);
    }
    navigate(targetPath, { replace: true });
  }

  function onMainSubmit(e: FormEvent) {
    e.preventDefault();
    void finish(false);
  }

  function onAdvancedSubmit(e: FormEvent) {
    e.preventDefault();
    void finish(true);
  }

  const segClass = (active: boolean) =>
    `inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
      active
        ? 'bg-[var(--accent)] font-bold text-[var(--on)]'
        : 'border border-[var(--line)] bg-transparent text-[var(--text)] hover:bg-[var(--surface)]'
    }`;

  if (step === 'advanced') {
    const planOptions: { value: ProgramChoice; label: string }[] = [
      { value: 'wizard', label: t('onboarding.programWizard') },
      { value: 'blank', label: t('onboarding.programBlank') },
      { value: 'later', label: t('onboarding.programLater') },
    ];
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-5 py-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStep('main')}
            aria-label={t('common.back')}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--text)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            ←
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t('onboarding.advancedTitle')}</h1>
            <p className="text-xs text-[var(--muted)]">{t('onboarding.advancedHint')}</p>
          </div>
        </div>

        <form onSubmit={onAdvancedSubmit} className="flex flex-1 flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm text-[var(--muted)]">{t('onboarding.unit')}</legend>
            <div className="flex gap-2">
              {(['kg', 'lb'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={unit === u}
                  onClick={() => setUnit(u)}
                  className={segClass(unit === u)}
                >
                  {u}
                </button>
              ))}
            </div>
          </fieldset>

          {mode === 'solo' && (
            <>
              <Field label={t('onboarding.bodyweightLabel')}>
                {(id) => (
                  <div className="flex items-center gap-2">
                    <NumberInput
                      id={id}
                      decimal
                      placeholder={`70`}
                      value={bodyweight}
                      onValueChange={setBodyweight}
                    />
                    <span className="shrink-0 text-sm text-[var(--muted)]">{unit}</span>
                  </div>
                )}
              </Field>

              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm text-[var(--muted)]">
                  {t('onboarding.programSetup')}
                </legend>
                <div className="flex flex-col gap-2">
                  {planOptions.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={programChoice === o.value}
                      onClick={() => setProgramChoice(o.value)}
                      className={`flex min-h-11 items-center rounded-xl border bg-[var(--surface)] px-3 text-left text-sm text-[var(--text)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                        programChoice === o.value
                          ? 'border-2 border-[var(--accent)] font-semibold'
                          : 'border-[var(--line)] hover:bg-[var(--inset)]'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          <div className="mt-auto pt-4">
            <Button
              type="submit"
              variant="primary"
              disabled={!canSubmit}
              className="min-h-12 w-full rounded-xl text-base"
            >
              {t('onboarding.done')}
            </Button>
          </div>
        </form>
      </main>
    );
  }

  const themeModes: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: t('settings.theme.system') },
    { value: 'light', label: t('settings.theme.light') },
    { value: 'dark', label: t('settings.theme.dark') },
  ];

  const modeCards: { value: AppMode; title: string; sub: string }[] = [
    { value: 'solo', title: t('onboarding.soloTitle'), sub: t('onboarding.soloSub') },
    { value: 'coach', title: t('onboarding.coachTitle'), sub: t('onboarding.coachSub') },
  ];

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-5 py-6">
      <div>
        <p className="text-sm text-[var(--muted)]">{t('onboarding.title')}</p>
        <h1 className="mt-0.5 text-2xl font-bold tracking-tight">{t('onboarding.beforeStart')}</h1>
      </div>

      <form onSubmit={onMainSubmit} className="flex flex-1 flex-col gap-4">
        {/* 1. Language */}
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-xs text-[var(--muted)]">{t('onboarding.language')}</legend>
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={locale === 'zh-TW'}
              onClick={() => selectLanguage('zh-TW')}
              className={segClass(locale === 'zh-TW')}
            >
              {t('settings.locale.zhTW')}
            </button>
            <button
              type="button"
              aria-pressed={locale === 'en'}
              onClick={() => selectLanguage('en')}
              className={segClass(locale === 'en')}
            >
              {t('settings.locale.en')}
            </button>
          </div>
        </fieldset>

        {/* 2. Theme palette (6 swatches) + system/light/dark */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-xs text-[var(--muted)]">{t('onboarding.theme')}</legend>
          <div className="grid grid-cols-6 gap-1.5">
            {PALETTE_IDS.map((id) => {
              const colors = PALETTES[id][pwa.resolvedTheme];
              const selected = pwa.palette === id;
              const name = t(`settings.palette.${id}`);
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={name}
                  aria-pressed={selected}
                  onClick={() => pwa.setPalette(id)}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-[var(--surface)] px-0.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    selected
                      ? 'border-2 border-[var(--accent)]'
                      : 'border border-[var(--line)] hover:bg-[var(--inset)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="relative flex size-7 items-center justify-center rounded-full"
                    style={{
                      background: `linear-gradient(135deg, ${colors.bg} 50%, ${colors.accent} 50%)`,
                    }}
                  >
                    {selected && (
                      <span
                        className="flex size-4 items-center justify-center rounded-full"
                        style={{ backgroundColor: colors.accent, color: colors.on }}
                      >
                        <svg
                          viewBox="0 0 16 16"
                          className="size-3 fill-none stroke-current"
                          strokeWidth="2.5"
                        >
                          <path
                            d="M3.5 8.5l3 3 6-6.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate text-[10px] leading-tight text-[var(--text)]">
                    {name}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            {themeModes.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={pwa.theme === m.value}
                onClick={() => pwa.setTheme(m.value)}
                className={`${segClass(pwa.theme === m.value)} text-xs whitespace-nowrap sm:text-sm`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </fieldset>

        {/* 3. Usage mode */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-xs text-[var(--muted)]">{t('onboarding.how')}</legend>
          <div className="flex flex-col gap-2">
            {modeCards.map((c) => {
              const selected = mode === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectMode(c.value)}
                  className={`flex min-h-16 flex-col justify-center rounded-2xl bg-[var(--surface)] px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    selected
                      ? 'border-2 border-[var(--accent)]'
                      : 'border border-[var(--line)] hover:bg-[var(--inset)]'
                  }`}
                >
                  <span className="text-base font-bold text-[var(--text)]">{c.title}</span>
                  <span className="mt-0.5 text-xs text-[var(--muted)]">{c.sub}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* 4. Name */}
        <Field
          label={
            mode === 'solo' ? t('onboarding.nameSoloShort') : t('onboarding.nameCoachOptional')
          }
        >
          {(id) => (
            <TextInput
              id={id}
              value={nameValue}
              required={mode === 'solo'}
              autoComplete="nickname"
              onChange={(e) => setCustomName(e.target.value)}
            />
          )}
        </Field>

        {/* 5 & 6. Start CTA + Advanced link */}
        <div className="mt-auto flex flex-col gap-1 pt-2">
          <Button
            type="submit"
            variant="primary"
            disabled={!canSubmit}
            className="min-h-12 w-full rounded-xl text-base"
          >
            {t('onboarding.start')}
          </Button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => setStep('advanced')}
            className="inline-flex min-h-11 items-center justify-center text-sm text-[var(--muted)] underline underline-offset-4 hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-50"
          >
            {t('onboarding.advancedLink')}
          </button>
        </div>
      </form>
    </main>
  );
}
