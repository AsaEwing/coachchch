// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'wouter';
import { buildGeneralFeedbackUrl } from '../../domain/feedback';
import { resolveSoloTrainee } from '../../domain/solo-today';
import { DEFAULT_PALETTE, PALETTE_IDS, PALETTES } from '../../domain/theme-palettes';
import type { WeightUnit } from '../../domain/units';
import {
  DEFAULT_REST_ALERT,
  DEFAULT_REST_SEC,
  type AppMode,
  type Settings,
} from '../../domain/schema/settings';
import { setDeviceLocale, useI18n, type Locale } from '../../i18n';
import { usePwa } from '../../pwa/context';
import type { ThemePreference } from '../../pwa/theme';
import { Button } from '../../ui/Button';
import { Field, NumberInput, Select, TextInput } from '../../ui/Field';
import { useRepo, useStoredSettings } from '../app/repo';
import { useFeedbackConfig } from '../feedback/context';
import { FeedbackLink } from '../feedback/FeedbackLink';
import { BackupSection } from './BackupSection';
import { DangerZoneSection } from './DangerZoneSection';
import { EquipmentProfilesSection } from './EquipmentProfilesSection';
import { UpdateCheckRow } from './UpdateCheckRow';

const SOURCE_CODE_URL = 'https://github.com/AsaEwing/coachchch';

/** Application settings, device status and general feedback (§5.6, §6.3, §9.1 ②, M13 §D). */
export function SettingsPage() {
  const { t } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const trainees = useLiveQuery(() => repo.list('trainees'), [repo]);
  const storedSoloId = useLiveQuery(() => repo.getSoloTraineeId(), [repo]);
  const storedAutoProgression = useLiveQuery(() => repo.getAutoProgression(), [repo]);
  const pwa = usePwa();
  const feedbackConfig = useFeedbackConfig();
  const [ownerDraft, setOwnerDraft] = useState<string | null>(null);

  if (!settings) return <p className="p-4 text-slate-400">{t('common.loading')}</p>;

  const currentMode: AppMode = settings.mode ?? 'coach';
  const restAlert = settings.restAlert ?? DEFAULT_REST_ALERT;
  const defaultRestSec = settings.defaultRestSec ?? DEFAULT_REST_SEC;
  const autoProgression = storedAutoProgression ?? true;
  const ownerValue = ownerDraft ?? settings.ownerName ?? '';
  const liveTrainees = trainees ?? [];
  const activeSolo = resolveSoloTrainee(liveTrainees, storedSoloId);

  async function save(patch: Partial<Settings>) {
    if (patch.locale) setDeviceLocale(patch.locale);
    await repo.updateSettings(patch);
  }

  async function switchMode(next: AppMode) {
    if (next === currentMode) return;
    if (next === 'solo') {
      const [list, existingSoloId] = await Promise.all([
        repo.list('trainees'),
        repo.getSoloTraineeId(),
      ]);
      const resolved = resolveSoloTrainee(list, existingSoloId);
      if (resolved && !existingSoloId) {
        await repo.setSoloTraineeId(resolved.id);
      }
    }
    await save({ mode: next });
  }

  const generalFeedbackUrl = buildGeneralFeedbackUrl(feedbackConfig, {
    appVersion: __APP_VERSION__,
    locale: settings.locale,
    platform: pwa.platform,
    standalone: pwa.standalone,
  });

  const persistLabel = t(`settings.device.persist.${pwa.persistStatus}`);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4">
      <h2 className="text-xl font-semibold">{t('settings.title')}</h2>

      {/* SE-1, SE-4, SE-5, M13 §D: Mode switch, owner, language, unit, rounding and theme */}
      <section
        aria-labelledby="settings-general-heading"
        className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
      >
        <h3 id="settings-general-heading" className="text-base font-semibold">
          {t('settings.general.title')}
        </h3>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-[var(--text2)]">{t('settings.mode')}</legend>
          <div className="flex gap-2">
            {(
              [
                ['solo', t('onboarding.soloTitle')],
                ['coach', t('onboarding.coachTitle')],
              ] as const
            ).map(([m, label]) => {
              const active = currentMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void switchMode(m)}
                  className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    active
                      ? 'bg-[var(--accent)] font-bold text-[var(--on)]'
                      : 'border border-[var(--line)] bg-transparent text-[var(--text)] hover:bg-[var(--inset)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--muted)]">
            {currentMode === 'solo' ? t('settings.modeHintSolo') : t('settings.modeHintCoach')}
          </p>
        </fieldset>

        {currentMode === 'solo' && liveTrainees.length > 1 && (
          <Field label={t('settings.soloTraineePick')} hint={t('settings.soloTraineePickHint')}>
            {(id) => (
              <Select
                id={id}
                value={activeSolo?.id ?? ''}
                onChange={(e) => void repo.setSoloTraineeId(e.target.value || null)}
              >
                {liveTrainees.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.nickname}
                    {tr.archived ? ` (${t('trainee.archived')})` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        <Field label={t('settings.ownerName')}>
          {(id) => (
            <TextInput
              id={id}
              value={ownerValue}
              onChange={(e) => setOwnerDraft(e.target.value)}
              onBlur={() => {
                const trimmed = ownerValue.trim();
                setOwnerDraft(null);
                if (trimmed !== (settings.ownerName ?? '')) {
                  void save({ ownerName: trimmed || undefined });
                }
              }}
            />
          )}
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('settings.locale')}>
            {(id) => (
              <Select
                id={id}
                value={settings.locale}
                onChange={(e) => void save({ locale: e.target.value as Locale })}
              >
                <option value="zh-TW">{t('settings.locale.zhTW')}</option>
                <option value="en">{t('settings.locale.en')}</option>
              </Select>
            )}
          </Field>

          <Field label={t('settings.displayUnit')} hint={t('settings.displayUnitHint')}>
            {(id) => (
              <Select
                id={id}
                value={settings.displayUnit}
                onChange={(e) => void save({ displayUnit: e.target.value as WeightUnit })}
              >
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </Select>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('settings.pctRounding')}>
            {(id) => (
              <Select
                id={id}
                value={settings.pctRounding}
                onChange={(e) =>
                  void save({ pctRounding: e.target.value as Settings['pctRounding'] })
                }
              >
                <option value="floor">{t('settings.pctRounding.floor')}</option>
                <option value="nearest">{t('settings.pctRounding.nearest')}</option>
              </Select>
            )}
          </Field>

          <Field label={t('settings.theme')}>
            {(id) => (
              <Select
                id={id}
                value={pwa.theme}
                onChange={(e) => pwa.setTheme(e.target.value as ThemePreference)}
              >
                <option value="system">{t('settings.theme.system')}</option>
                <option value="light">{t('settings.theme.light')}</option>
                <option value="dark">{t('settings.theme.dark')}</option>
              </Select>
            )}
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-[var(--text2)]">{t('settings.palette')}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PALETTE_IDS.map((id) => {
              const colors = PALETTES[id][pwa.resolvedTheme];
              const selected = pwa.palette === id;
              const name = t(`settings.palette.${id}`);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => pwa.setPalette(id)}
                  className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--inset)] font-semibold text-[var(--text)] ring-1 ring-[var(--accent)]'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--inset)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="flex shrink-0 items-center gap-0.5 rounded-md border border-[var(--line)] p-0.5"
                    style={{ backgroundColor: colors.bg }}
                  >
                    <span
                      className="size-3.5 rounded-xs"
                      style={{ backgroundColor: colors.surface }}
                    />
                    <span
                      className="size-3.5 rounded-xs"
                      style={{ backgroundColor: colors.accent }}
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {name}
                    {id === DEFAULT_PALETTE && (
                      <span className="ml-1 text-xs font-normal text-[var(--muted)]">
                        ({t('settings.palette.defaultTag')})
                      </span>
                    )}
                  </span>
                  {selected && (
                    <span aria-hidden="true" className="shrink-0 font-bold text-[var(--accent)]">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      </section>

      {/* SE-2 & SE-6: 1RM estimation & rest timer defaults */}
      <section
        aria-labelledby="settings-training-heading"
        className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
      >
        <h3 id="settings-training-heading" className="text-base font-semibold">
          {t('settings.training.title')}
        </h3>

        <Field label={t('settings.e1rmFormula')}>
          {(id) => (
            <Select
              id={id}
              value={settings.e1rmFormula}
              onChange={(e) =>
                void save({ e1rmFormula: e.target.value as Settings['e1rmFormula'] })
              }
            >
              <option value="epley">Epley</option>
              <option value="brzycki">Brzycki</option>
            </Select>
          )}
        </Field>

        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-sky-400"
            checked={settings.e1rmUseRpe}
            onChange={(e) => void save({ e1rmUseRpe: e.target.checked })}
          />
          {t('settings.e1rmUseRpe')}
        </label>

        <Field label={t('settings.defaultRestSec')} hint={t('settings.defaultRestSecHint')}>
          {(id) => (
            <NumberInput
              id={id}
              value={defaultRestSec}
              onValueChange={(v) => {
                if (v === null) return;
                const clamped = Math.min(3600, Math.max(0, Math.round(v)));
                void save({ defaultRestSec: clamped });
              }}
            />
          )}
        </Field>

        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="mb-1 text-slate-300">{t('session.alerts')}</legend>
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="size-5 accent-sky-400"
              checked={restAlert.vibrate}
              onChange={(e) =>
                void save({ restAlert: { ...restAlert, vibrate: e.target.checked } })
              }
            />
            {t('session.vibrate')}
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="size-5 accent-sky-400"
              checked={restAlert.sound}
              onChange={(e) => void save({ restAlert: { ...restAlert, sound: e.target.checked } })}
            />
            {t('session.sound')}
          </label>
        </fieldset>

        {/* M14: Auto-progression toggle & double-progression rules */}
        <div className="flex flex-col gap-3 border-t border-[var(--line)] pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--text)]">
                {t('progression.settings.title')}
              </div>
              <p className="text-xs text-[var(--muted)]">{t('progression.settings.subtitle')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoProgression}
              aria-label={t('progression.settings.title')}
              onClick={() => void repo.setAutoProgression(!autoProgression)}
              className={`inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                autoProgression
                  ? 'bg-[var(--accent)] text-[var(--on)]'
                  : 'border border-[var(--line2)] bg-transparent text-[var(--muted)] hover:bg-[var(--inset)]'
              }`}
            >
              {autoProgression ? t('progression.settings.on') : t('progression.settings.off')}
            </button>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--inset)] p-3 text-xs leading-relaxed text-[var(--text)]">
            <h4 className="text-sm font-semibold text-[var(--text)]">
              {t('progression.settings.rulesTitle')}
            </h4>
            <p className="text-[var(--text2)]">{t('progression.settings.rulesIntro')}</p>
            <ul className="flex flex-col gap-1">
              <li>
                <strong className="font-semibold">{t('progression.settings.rule1Head')}</strong> →{' '}
                {t('progression.settings.rule1Body')}
              </li>
              <li>
                <strong className="font-semibold">{t('progression.settings.rule2Head')}</strong> →{' '}
                {t('progression.settings.rule2Body')}
              </li>
              <li>
                <strong className="font-semibold">{t('progression.settings.rule3Head')}</strong> →{' '}
                {t('progression.settings.rule3Body')}
              </li>
            </ul>
            <p className="text-[var(--muted)]">{t('progression.settings.scopeNote')}</p>
          </div>

          <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--inset)] p-3 text-xs">
            <h4 className="text-sm font-semibold text-[var(--text)]">
              {t('progression.settings.eqTitle')}
            </h4>
            <dl className="divide-y divide-[var(--line)]">
              {(
                [
                  ['progression.settings.eqBarbell', 'progression.settings.eqBarbellStep'],
                  ['progression.settings.eqDumbbell', 'progression.settings.eqDumbbellStep'],
                  ['progression.settings.eqMachine', 'progression.settings.eqMachineStep'],
                  ['progression.settings.eqNone', 'progression.settings.eqNoneStep'],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 py-1.5">
                  <dt className="text-[var(--text)]">{t(k)}</dt>
                  <dd className="shrink-0 font-medium text-[var(--text2)]">{t(v)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* SE-1: Equipment profiles (§7.4) */}
      <EquipmentProfilesSection />

      {/* SE-3 & §6.4-§6.6: Backup & import */}
      <BackupSection settings={settings} onSave={save} />

      {/* §9: Exercise library & feedback */}
      <section
        aria-labelledby="settings-feedback-heading"
        className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
      >
        <h3 id="settings-feedback-heading" className="text-base font-semibold">
          {t('settings.feedback.title')}
        </h3>
        <p className="text-sm text-slate-300">{t('settings.feedback.hint')}</p>
        <p className="text-xs text-slate-400">
          {t('settings.feedback.prefillInfo', {
            version: __APP_VERSION__,
            locale: settings.locale,
            platform: pwa.platform,
            standalone: pwa.standalone
              ? t('settings.device.standalone')
              : t('settings.device.browserTab'),
          })}
        </p>
        <div className="flex flex-wrap gap-2">
          <FeedbackLink url={generalFeedbackUrl} label={t('feedback.sendGeneral')} />
          <Link
            href="/exercises"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-slate-700 px-3 text-sm text-slate-100 transition-colors hover:bg-slate-600 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            {t('settings.exercisesLink')}
          </Link>
        </div>
      </section>

      {/* §6.3 & §16.2: Device status, iOS install guide & About */}
      <section
        aria-labelledby="settings-device-heading"
        className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
      >
        <h3 id="settings-device-heading" className="text-base font-semibold">
          {t('settings.device.title')}
        </h3>
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-lg bg-slate-900/60 p-3">
            <dt className="text-xs text-slate-400">{t('settings.device.displayMode')}</dt>
            <dd className="mt-1 font-medium">
              {pwa.standalone ? t('settings.device.standalone') : t('settings.device.browserTab')}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-900/60 p-3">
            <dt className="text-xs text-slate-400">{t('settings.device.persistLabel')}</dt>
            <dd className="mt-1 font-medium">{persistLabel}</dd>
          </div>
        </dl>
        {pwa.iosSafari && !pwa.standalone && (
          <p className="rounded-lg border border-[var(--warn)] bg-[var(--inset)] p-3 text-sm text-[var(--text)]">
            {t('settings.device.iosWarning')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => pwa.setIosGuideOpen(true)}>
            {t('settings.device.openIosGuide')}
          </Button>
        </div>
        <UpdateCheckRow sourceCodeUrl={SOURCE_CODE_URL} />
      </section>

      <DangerZoneSection />
    </div>
  );
}
