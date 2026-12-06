// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { forwardRef, type ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--accent)] text-[var(--on)] hover:opacity-90 font-semibold',
  secondary:
    'border border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--inset)]',
  danger: 'bg-[var(--danger)] text-[var(--danger-on)] hover:opacity-90 font-semibold',
  ghost: 'text-[var(--text2)] hover:bg-[var(--surface)]',
};

/** Touch-friendly button: at least 44×44 px (§12). */
export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }
>(function Button({ variant = 'secondary', className = '', type = 'button', ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
});
