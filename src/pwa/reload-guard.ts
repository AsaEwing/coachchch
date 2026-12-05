// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
/** True when the user is actively on a workout logging screen (/sessions/:id). */
export function isSessionPath(pathname: string): boolean {
  return /^\/sessions\/[^/]+/.test(pathname);
}

/**
 * Routes with no long-lived unsaved editor state where an automatic reload on
 * cross-tab DB `versionchange` is safe (provided no dialog or input is active).
 *
 * Excluded (never auto-reloaded): /sessions/:id, /programs/:id, /programs/:id/print/...,
 * /trainees/new, /trainees/:id/edit, /trainees/:id/programs/wizard, /templates/wizard.
 */
export function isSafeAutoReloadPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (
    path === '/' ||
    path === '/programs' ||
    path === '/analysis' ||
    path === '/templates' ||
    path === '/tools/1rm' ||
    path === '/exercises' ||
    path === '/settings'
  ) {
    return true;
  }
  return /^\/trainees\/(?!new$)[^/]+(?:\/analysis|\/progress(?:\/[^/]+)?)?$/.test(path);
}

/**
 * Detects whether a modal dialog is open or an editable field is focused
 * (e.g., editing coach name on /settings or typing in Onboarding), so auto-reload
 * does not discard in-progress input.
 */
export function hasActiveEditContext(doc: Document | undefined = globalThis.document): boolean {
  if (!doc) return false;
  if (doc.querySelector('[role="dialog"], [role="alertdialog"]')) return true;
  const active = doc.activeElement;
  if (!active) return false;
  const tag = active.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (active as HTMLElement).isContentEditable === true;
}

/** Combined guard: safe route AND no active dialog/input focus. */
export function canAutoReloadNow(pathname: string, doc?: Document): boolean {
  return isSafeAutoReloadPath(pathname) && !hasActiveEditContext(doc);
}
