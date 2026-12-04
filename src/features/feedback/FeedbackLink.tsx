// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useI18n } from '../../i18n';
import { Button, type ButtonVariant } from '../../ui/Button';

const LINK_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-sky-500 text-slate-950 hover:bg-sky-400 font-semibold',
  secondary: 'bg-slate-700 text-slate-100 hover:bg-slate-600',
  danger: 'bg-rose-600 text-white hover:bg-rose-500 font-semibold',
  ghost: 'text-slate-200 hover:bg-slate-800',
};

/**
 * External feedback link (Google Form / GitHub Issue, §9).
 * Always opens in a new tab with noopener noreferrer; disabled with "not yet open" when baseUrl is empty.
 */
export function FeedbackLink({
  url,
  label,
  ariaLabel,
  variant = 'secondary',
  onOpen,
  className = '',
}: {
  url: string | null;
  label: string;
  ariaLabel?: string;
  variant?: ButtonVariant;
  onOpen?: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  if (!url) {
    return (
      <Button
        variant={variant}
        disabled
        aria-label={ariaLabel ? `${ariaLabel}（${t('feedback.unavailable')}）` : undefined}
        className={className}
      >
        <span>{label}</span>
        <span className="text-xs opacity-80">（{t('feedback.unavailable')}）</span>
      </Button>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      onClick={onOpen}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${LINK_VARIANTS[variant]} ${className}`}
    >
      {label}
    </a>
  );
}
