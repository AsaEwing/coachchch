// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { buildExerciseFeedbackUrl, exerciseToFeedbackPayload } from '../../domain/feedback';
import { exerciseName, searchExercises } from '../../domain/library';
import { Equipment, Muscle, type LibraryTier } from '../../domain/schema/library';
import { useI18n } from '../../i18n';
import { equipmentKey, muscleKey } from '../../i18n/vocabulary';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Select, TextInput } from '../../ui/Field';
import { useRepo } from '../app/repo';
import { useFeedbackConfig } from '../feedback/context';
import { FeedbackLink } from '../feedback/FeedbackLink';
import { CustomExerciseForm } from './CustomExerciseForm';
import { useLibrary } from './library';

const PAGE = 80;

/** Standalone exercise library browser with custom exercise reporting (§5.2, §9.1 ①). */
export function ExercisesPage() {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const feedbackConfig = useFeedbackConfig();
  const { status, exercises } = useLibrary();
  const customList = useLiveQuery(() => repo.list('customExercises'), [repo]);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [tier, setTier] = useState<LibraryTier>('default');
  const [creating, setCreating] = useState(false);

  const customById = useMemo(() => new Map((customList ?? []).map((e) => [e.id, e])), [customList]);

  const results = useMemo(
    () =>
      searchExercises(exercises, query, {
        tier,
        ...(muscle ? { muscle } : {}),
        ...(equipment ? { equipment } : {}),
      }),
    [exercises, query, muscle, equipment, tier],
  );

  const suggestUrl = buildExerciseFeedbackUrl(feedbackConfig, {
    ...(query.trim()
      ? locale === 'zh-TW'
        ? { nameZh: query.trim() }
        : { nameEn: query.trim() }
      : {}),
    ...(muscle ? { primaryMuscles: [muscle] } : {}),
    ...(equipment ? { equipment: [equipment] } : {}),
    appVersion: __APP_VERSION__,
    locale,
  });

  async function markReported(id: string) {
    const record = customById.get(id);
    if (!record) return;
    await repo.save('customExercises', { ...record, reportedAt: new Date().toISOString() });
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t('exercises.title')}</h2>
        <Button variant="primary" onClick={() => setCreating(true)}>
          ＋ {t('picker.newCustom')}
        </Button>
      </div>

      <TextInput
        type="search"
        aria-label={t('picker.search')}
        placeholder={t('picker.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="grid grid-cols-2 gap-2">
        <Select
          aria-label={t('picker.muscle')}
          value={muscle}
          onChange={(e) => setMuscle(e.target.value)}
        >
          <option value="">
            {t('picker.muscle')}：{t('picker.all')}
          </option>
          {Muscle.options.map((m) => (
            <option key={m} value={m}>
              {t(muscleKey(m))}
            </option>
          ))}
        </Select>
        <Select
          aria-label={t('picker.equipment')}
          value={equipment}
          onChange={(e) => setEquipment(e.target.value)}
        >
          <option value="">
            {t('picker.equipment')}：{t('picker.all')}
          </option>
          {Equipment.options.map((x) => (
            <option key={x} value={x}>
              {t(equipmentKey(x))}
            </option>
          ))}
        </Select>
      </div>

      <div role="radiogroup" className="grid grid-cols-2 gap-2">
        {(['default', 'more'] as const).map((value) => (
          <Button
            key={value}
            role="radio"
            aria-checked={tier === value}
            variant={tier === value ? 'primary' : 'secondary'}
            onClick={() => setTier(value)}
          >
            {t(`picker.tier.${value}`)}
          </Button>
        ))}
      </div>

      {status === 'loading' && <p className="text-slate-400">{t('picker.loading')}</p>}
      {status === 'error' && (
        <p role="alert" className="text-rose-300">
          {t('picker.loadFailed')}
        </p>
      )}
      {status !== 'loading' && results.length === 0 && (
        <p className="text-slate-400">{t('picker.noResults')}</p>
      )}

      <ul className="flex flex-col gap-2">
        {results.slice(0, PAGE).map((e) => {
          const main = exerciseName(e, locale);
          const other = locale === 'zh-TW' ? e.name.en : e.name['zh-TW'];
          const reportUrl = e.custom
            ? buildExerciseFeedbackUrl(
                feedbackConfig,
                exerciseToFeedbackPayload(e, { appVersion: __APP_VERSION__, locale }),
              )
            : null;
          return (
            <li
              key={e.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-800/40 px-3 py-1"
            >
              <Link
                href={`/exercises/${encodeURIComponent(e.id)}`}
                className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-lg py-1 hover:text-[var(--accent-hi)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {main}
                  {e.custom && (
                    <span className="rounded bg-amber-500/20 px-1.5 text-xs text-amber-200">
                      {t('picker.custom')}
                    </span>
                  )}
                </span>
                {other && other !== main && <span className="text-xs text-slate-400">{other}</span>}
              </Link>
              {e.custom && (
                <FeedbackLink
                  url={reportUrl}
                  label={t('feedback.reportExercise')}
                  ariaLabel={t('feedback.reportExerciseAria', { name: main })}
                  onOpen={() => void markReported(e.id)}
                />
              )}
            </li>
          );
        })}
      </ul>

      <section
        aria-label={t('feedback.suggestExercise')}
        className="mt-2 flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
      >
        <h3 className="text-base font-semibold">{t('exercises.suggestTitle')}</h3>
        <p className="text-sm text-slate-300">{t('exercises.suggestHint')}</p>
        <div>
          <FeedbackLink url={suggestUrl} label={t('feedback.suggestExercise')} />
        </div>
        <p className="text-xs text-slate-400">{t('feedback.cc0Notice')}</p>
      </section>

      <Dialog open={creating} onOpenChange={setCreating} title={t('custom.title')}>
        <CustomExerciseForm
          initialName={query}
          onCancel={() => setCreating(false)}
          onCreated={() => setCreating(false)}
        />
      </Dialog>
    </div>
  );
}
