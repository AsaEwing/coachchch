// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';

export interface PickRowItem {
  key: string;
  main: string;
  sub: string;
  tag: string;
}

export interface PickGroup {
  id: string;
  title: string;
  hint: string;
  items: PickRowItem[];
}

export interface PickStepProps {
  groups: PickGroup[];
  deselected: ReadonlySet<string>;
  selectedCount: number;
  onToggleItem: (key: string) => void;
  onToggleGroup: (keys: string[], selectAll: boolean) => void;
  onPreview: () => void;
}

/** Step 1 of Exercise Report: review & check/uncheck items grouped by aliases, custom, and unmatched. */
export function PickStep({
  groups,
  deselected,
  selectedCount,
  onToggleItem,
  onToggleGroup,
  onPreview,
}: PickStepProps) {
  const { t } = useI18n();
  const nonEmptyGroups = groups.filter((g) => g.items.length > 0);

  if (nonEmptyGroups.length === 0) {
    return (
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 text-center text-sm leading-relaxed text-[var(--muted)]">
        <p>{t('exerciseReport.pick.empty')}</p>
      </section>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="text-sm leading-relaxed text-[var(--muted)]">
        {t('exerciseReport.pick.intro')}
      </p>

      <div className="flex flex-col gap-5">
        {nonEmptyGroups.map((group) => {
          const groupSelectedCount = group.items.filter((it) => !deselected.has(it.key)).length;
          const allSelected = groupSelectedCount === group.items.length;
          const groupKeys = group.items.map((it) => it.key);

          return (
            <section
              key={group.id}
              aria-labelledby={`report-group-${group.id}`}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3
                  id={`report-group-${group.id}`}
                  className="text-sm font-bold text-[var(--text)]"
                >
                  {t('exerciseReport.pick.groupCount', {
                    title: group.title,
                    selected: groupSelectedCount,
                    total: group.items.length,
                  })}
                </h3>
                <button
                  type="button"
                  onClick={() => onToggleGroup(groupKeys, !allSelected)}
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] bg-transparent px-3 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  {allSelected
                    ? t('exerciseReport.pick.deselectAll')
                    : t('exerciseReport.pick.selectAll')}
                </button>
              </div>
              <p className="text-xs text-[var(--muted)]">{group.hint}</p>

              <div className="flex flex-col gap-1.5">
                {group.items.map((item) => {
                  const checked = !deselected.has(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => onToggleItem(item.key)}
                      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-left text-[var(--text)] transition-colors hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                          checked
                            ? 'bg-[var(--accent)] text-[var(--on)]'
                            : 'border-2 border-[var(--line2)] bg-transparent'
                        }`}
                      >
                        {checked ? '✓' : ''}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm font-medium ${
                            checked ? 'text-[var(--text)]' : 'text-[var(--muted)] line-through'
                          }`}
                        >
                          {item.main}
                        </span>
                        {item.sub && (
                          <span className="block truncate text-xs text-[var(--muted)]">
                            {item.sub}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 rounded-full bg-[var(--inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)]">
                        {item.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="sticky bottom-0 mt-auto border-t border-[var(--line)] bg-[var(--bg)] pt-3">
        <Button
          variant="primary"
          disabled={selectedCount === 0}
          onClick={onPreview}
          className="min-h-12 w-full text-base font-bold"
        >
          {selectedCount > 0
            ? t('exerciseReport.pick.previewCta', { count: selectedCount })
            : t('exerciseReport.pick.selectAtLeastOne')}
        </Button>
      </div>
    </div>
  );
}
