// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState, type FormEvent } from 'react';
import { availableWeights, BUILTIN_EQUIPMENT_PROFILES } from '../../domain/equipment';
import { uuidv7 } from '../../domain/ids';
import type { WeightUnit } from '../../domain/units';
import { EquipmentProfile } from '../../domain/schema/equipment';
import { formatNumber, useI18n, type Locale } from '../../i18n';
import { equipmentProfileName } from '../../i18n/equipment';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, NumberInput, Select, TextInput } from '../../ui/Field';
import { useRepo } from '../app/repo';

type ProfileMode = EquipmentProfile['mode'];
type Plate = Extract<EquipmentProfile, { mode: 'plates' }>['plates'][number];

function parseWeightList(raw: string): number[] | null {
  const parts = raw
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return nums;
}

function summarizeProfile(profile: EquipmentProfile, locale: Locale): string {
  const weights = availableWeights(profile);
  const first = weights[0];
  const last = weights[weights.length - 1];
  if (first === undefined || last === undefined) return profile.unit;
  return `${formatNumber(first, locale, 2)}–${formatNumber(last, locale, 2)} ${profile.unit}（${formatNumber(weights.length, locale, 0)}）`;
}

/** Built-in (read-only) and custom equipment profiles manager (§5.6 SE-1, §7.4). */
export function EquipmentProfilesSection() {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const custom = useLiveQuery(() => repo.list('equipmentProfiles'), [repo]) ?? [];
  const [editing, setEditing] = useState<EquipmentProfile | 'new' | null>(null);

  return (
    <section
      aria-labelledby="settings-equipment-heading"
      className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="settings-equipment-heading" className="text-base font-semibold">
          {t('settings.equipment.title')}
        </h3>
        <Button variant="primary" onClick={() => setEditing('new')}>
          ＋ {t('settings.equipment.add')}
        </Button>
      </div>
      <p className="text-xs text-slate-400">{t('settings.equipment.hint')}</p>

      <ul className="flex flex-col gap-2">
        {BUILTIN_EQUIPMENT_PROFILES.map((p) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 px-3 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-sm font-medium">
                {equipmentProfileName(p, t)}
                <span className="rounded bg-slate-700 px-1.5 py-0.5 text-xs text-slate-300">
                  {t('settings.equipment.builtin')}
                </span>
              </span>
              <span className="text-xs text-slate-400">{summarizeProfile(p, locale)}</span>
            </div>
          </li>
        ))}
        {custom.map((p) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 px-3 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">{p.name}</span>
              <span className="text-xs text-slate-400">{summarizeProfile(p, locale)}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setEditing(p)}>
                {t('common.edit')}
              </Button>
              <Button
                variant="ghost"
                aria-label={`${t('common.delete')} ${p.name}`}
                onClick={() => void repo.remove('equipmentProfiles', p.id)}
              >
                {t('common.delete')}
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {editing !== null && (
        <EquipmentProfileDialog
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function EquipmentProfileDialog({
  initial,
  onClose,
}: {
  initial: EquipmentProfile | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const [name, setName] = useState(initial?.name ?? '');
  const [unit, setUnit] = useState<WeightUnit>(initial?.unit ?? 'kg');
  const [mode, setMode] = useState<ProfileMode>(initial?.mode ?? 'step');
  const [min, setMin] = useState<number | null>(initial?.mode === 'step' ? initial.min : 2);
  const [max, setMax] = useState<number | null>(initial?.mode === 'step' ? initial.max : 50);
  const [step, setStep] = useState<number | null>(initial?.mode === 'step' ? initial.step : 2);
  const [listText, setListText] = useState(
    initial?.mode === 'list' ? initial.list.join(', ') : '10, 20, 30, 40, 50',
  );
  const [bar, setBar] = useState<number | null>(initial?.mode === 'plates' ? initial.bar : 20);
  const [plates, setPlates] = useState<Plate[]>(
    initial?.mode === 'plates'
      ? initial.plates
      : [
          { weight: 20, pairs: 2 },
          { weight: 10, pairs: 1 },
          { weight: 5, pairs: 1 },
          { weight: 2.5, pairs: 1 },
          { weight: 1.25, pairs: 1 },
        ],
  );
  const [error, setError] = useState('');

  const draftCandidate = useMemo(() => {
    const id = initial?.id ?? uuidv7();
    const now = new Date().toISOString();
    const base = {
      id,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
      name: name.trim(),
      unit,
    };
    if (mode === 'step') {
      if (min === null || max === null || step === null) return null;
      return EquipmentProfile.safeParse({ ...base, mode: 'step', min, max, step });
    }
    if (mode === 'list') {
      const list = parseWeightList(listText);
      if (!list) return null;
      return EquipmentProfile.safeParse({ ...base, mode: 'list', list });
    }
    if (bar === null) return null;
    return EquipmentProfile.safeParse({ ...base, mode: 'plates', bar, plates });
  }, [initial, name, unit, mode, min, max, step, listText, bar, plates]);

  const preview = useMemo(() => {
    if (!draftCandidate?.success) return null;
    const weights = availableWeights(draftCandidate.data);
    return weights.length > 0
      ? t('settings.equipment.preview', {
          count: weights.length,
          min: weights[0]!,
          max: weights[weights.length - 1]!,
          unit,
        })
      : null;
  }, [draftCandidate, t, unit]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draftCandidate?.success) {
      setError(t('settings.equipment.invalid'));
      return;
    }
    setError('');
    await repo.save('equipmentProfiles', draftCandidate.data);
    onClose();
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={initial ? t('settings.equipment.editTitle') : t('settings.equipment.addTitle')}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('settings.equipment.name')}>
          {(id) => (
            <TextInput id={id} required value={name} onChange={(e) => setName(e.target.value)} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('calc.unit')}>
            {(id) => (
              <Select id={id} value={unit} onChange={(e) => setUnit(e.target.value as WeightUnit)}>
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </Select>
            )}
          </Field>
          <Field label={t('settings.equipment.mode')}>
            {(id) => (
              <Select id={id} value={mode} onChange={(e) => setMode(e.target.value as ProfileMode)}>
                <option value="step">{t('settings.equipment.mode.step')}</option>
                <option value="list">{t('settings.equipment.mode.list')}</option>
                <option value="plates">{t('settings.equipment.mode.plates')}</option>
              </Select>
            )}
          </Field>
        </div>

        {mode === 'step' && (
          <div className="grid grid-cols-3 gap-2">
            <Field label={t('settings.equipment.min')}>
              {(id) => <NumberInput id={id} decimal value={min} onValueChange={setMin} />}
            </Field>
            <Field label={t('settings.equipment.max')}>
              {(id) => <NumberInput id={id} decimal value={max} onValueChange={setMax} />}
            </Field>
            <Field label={t('settings.equipment.step')}>
              {(id) => <NumberInput id={id} decimal value={step} onValueChange={setStep} />}
            </Field>
          </div>
        )}

        {mode === 'list' && (
          <Field label={t('settings.equipment.list')} hint={t('settings.equipment.listHint')}>
            {(id) => (
              <TextInput id={id} value={listText} onChange={(e) => setListText(e.target.value)} />
            )}
          </Field>
        )}

        {mode === 'plates' && (
          <div className="flex flex-col gap-3">
            <Field label={t('settings.equipment.bar')}>
              {(id) => <NumberInput id={id} decimal value={bar} onValueChange={setBar} />}
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-sm text-slate-300">{t('settings.equipment.plates')}</span>
              {plates.map((p, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <NumberInput
                    decimal
                    aria-label={t('settings.equipment.plateWeight')}
                    value={p.weight}
                    onValueChange={(v) =>
                      setPlates((prev) =>
                        prev.map((x, i) => (i === idx && v && v > 0 ? { ...x, weight: v } : x)),
                      )
                    }
                  />
                  <NumberInput
                    aria-label={t('settings.equipment.platePairs')}
                    value={p.pairs}
                    onValueChange={(v) =>
                      setPlates((prev) =>
                        prev.map((x, i) =>
                          i === idx && v && v >= 1 ? { ...x, pairs: Math.round(v) } : x,
                        ),
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    aria-label={t('common.delete')}
                    onClick={() => setPlates((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    ✕
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  variant="secondary"
                  onClick={() => setPlates((prev) => [...prev, { weight: 2.5, pairs: 1 }])}
                >
                  ＋ {t('settings.equipment.addPlate')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {preview && <p className="text-xs text-sky-200">{preview}</p>}
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary">
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
