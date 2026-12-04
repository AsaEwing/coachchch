// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useMemo, useState } from 'react';
import { exerciseName, searchExercises } from '../../domain/library';
import { Equipment, Muscle, type LibraryTier } from '../../domain/schema/library';
import { useI18n } from '../../i18n';
import { equipmentKey, muscleKey } from '../../i18n/vocabulary';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Select, TextInput } from '../../ui/Field';
import { CustomExerciseForm } from './CustomExerciseForm';
import { useLibrary, type PickerExercise } from './library';

const PAGE = 60;

/** Search the library and custom exercises by name, muscle and equipment (§5.2 EX-2, EX-3). */
export function ExercisePicker({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (exercise: PickerExercise) => void;
}) {
  const { t, locale } = useI18n();
  const { status, exercises } = useLibrary();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [tier, setTier] = useState<LibraryTier>('default');
  const [creating, setCreating] = useState(false);

  const results = useMemo(
    () =>
      searchExercises(exercises, query, {
        tier,
        ...(muscle ? { muscle } : {}),
        ...(equipment ? { equipment } : {}),
      }),
    [exercises, query, muscle, equipment, tier],
  );

  function pick(e: PickerExercise) {
    onPick(e);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={creating ? t('custom.title') : t('picker.title')}
    >
      {creating ? (
        <CustomExerciseForm
          initialName={query}
          onCancel={() => setCreating(false)}
          onCreated={(e) => pick(e)}
        />
      ) : (
        <div className="flex min-h-0 flex-col gap-3">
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
          <Button onClick={() => setCreating(true)}>＋ {t('picker.newCustom')}</Button>
          {status === 'loading' && <p className="text-slate-400">{t('picker.loading')}</p>}
          {status === 'error' && (
            <p role="alert" className="text-rose-300">
              {t('picker.loadFailed')}
            </p>
          )}
          {status !== 'loading' && results.length === 0 && (
            <p className="text-slate-400">{t('picker.noResults')}</p>
          )}
          <ul className="flex flex-col gap-1">
            {results.slice(0, PAGE).map((e) => {
              const main = exerciseName(e, locale);
              const other = locale === 'zh-TW' ? e.name.en : e.name['zh-TW'];
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => pick(e)}
                    className="flex min-h-12 w-full flex-col items-start justify-center rounded-lg px-3 py-1 text-left hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span className="flex items-center gap-2">
                      {main}
                      {e.custom && (
                        <span className="rounded bg-amber-500/20 px-1.5 text-xs text-amber-200">
                          {t('picker.custom')}
                        </span>
                      )}
                    </span>
                    {other && other !== main && (
                      <span className="text-xs text-slate-400">{other}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
