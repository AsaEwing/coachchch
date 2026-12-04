// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { WeightUnit } from '../domain/units';
import type { Locale } from './dictionary';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseLocalDate(isoDate: string): Date | null {
  const m = ISO_DATE.exec(isoDate);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const numberFormatters = new Map<string, Intl.NumberFormat>();

function getDateFormatter(locale: Locale, key: string, options: Intl.DateTimeFormatOptions) {
  const cacheKey = `${locale}:${key}`;
  let fmt = dateFormatters.get(cacheKey);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    dateFormatters.set(cacheKey, fmt);
  }
  return fmt;
}

function getNumberFormatter(locale: Locale, key: string, options: Intl.NumberFormatOptions) {
  const cacheKey = `${locale}:${key}`;
  let fmt = numberFormatters.get(cacheKey);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, options);
    numberFormatters.set(cacheKey, fmt);
  }
  return fmt;
}

/** Locale-aware date display using medium style (e.g. "2026年12月2日" or "Dec 2, 2026") (§10). */
export function formatDate(isoDate: string, locale: Locale): string {
  const date = parseLocalDate(isoDate);
  if (!date) return isoDate;
  return getDateFormatter(locale, 'medium', { dateStyle: 'medium' }).format(date);
}

/** Compact month/day label for tight tables and chart axes (§10). */
export function formatShortDate(isoDate: string, locale: Locale): string {
  const date = parseLocalDate(isoDate);
  if (!date) return isoDate;
  return getDateFormatter(locale, 'short', { month: 'numeric', day: 'numeric' }).format(date);
}

/** Locale-aware timestamp display (e.g. last backup time). */
export function formatDateTime(isoDateTime: string, locale: Locale): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  return getDateFormatter(locale, 'datetime', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

/** Locale-aware decimal/integer number display (§10). */
export function formatNumber(value: number, locale: Locale, maximumFractionDigits = 1): string {
  return getNumberFormatter(locale, `num:${maximumFractionDigits}`, {
    maximumFractionDigits,
  }).format(value);
}

/** Locale-aware weight display keeping value and unit separated by a space. */
export function formatWeight(value: number, unit: WeightUnit, locale: Locale): string {
  return `${formatNumber(value, locale, 1)} ${unit}`;
}

/** Locale-aware integer percentage (input is 0–100, e.g. 85 -> "85%"). */
export function formatPercent(percentValue: number, locale: Locale): string {
  return getNumberFormatter(locale, 'pct', {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(percentValue / 100);
}
