// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Button } from './Button';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** A "⋯" overflow menu for secondary actions, keeping rows usable at 360 px. */
export function Menu({
  label,
  items,
  text,
}: {
  label: string;
  items: MenuItem[];
  /** Visible trigger text instead of "⋯" (the label is then not needed for screen readers). */
  text?: string;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {text ? (
          <Button>{text} ▾</Button>
        ) : (
          <Button variant="ghost" aria-label={label}>
            ⋯
          </Button>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-52 rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-100 shadow-xl"
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.label}
              disabled={item.disabled}
              onSelect={item.onSelect}
              className={`flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[highlighted]:bg-slate-700 ${item.danger ? 'text-rose-300' : ''}`}
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
