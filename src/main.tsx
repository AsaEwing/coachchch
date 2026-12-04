// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Must run before any module that parses with Zod at load time (strict CSP, §12).
import './zod-csp';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { RepoProvider } from './features/app/RepoProvider';
import { SettingsI18nProvider } from './features/app/SettingsI18nProvider';
import { LibraryProvider } from './features/exercises/LibraryProvider';
import { PwaProvider } from './pwa/PwaProvider';
import { registerServiceWorker } from './pwa/registerSW';
import { applyTheme, readThemePreference } from './pwa/theme';
import { CoachchchDB, Repository } from './storage';

applyTheme(readThemePreference());

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

const repo = new Repository(new CoachchchDB());

createRoot(root).render(
  <StrictMode>
    <RepoProvider repo={repo}>
      <SettingsI18nProvider>
        <PwaProvider>
          <LibraryProvider>
            <App />
          </LibraryProvider>
        </PwaProvider>
      </SettingsI18nProvider>
    </RepoProvider>
  </StrictMode>,
);

registerServiceWorker();

// Startup housekeeping (§6.5); failures must never block the UI.
void repo.purgeExpiredTombstones().catch(() => undefined);
