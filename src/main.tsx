// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Must run before any module that parses with Zod at load time (strict CSP, §12).
import './zod-csp';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from './features/app/ErrorBoundary';
import { RepoProvider } from './features/app/RepoProvider';
import { SettingsI18nProvider } from './features/app/SettingsI18nProvider';
import { LibraryProvider } from './features/exercises/LibraryProvider';
import { attachPreloadErrorHandler, setChunkRecoveryBeforeReload } from './pwa/chunk-recovery';
import { PwaProvider } from './pwa/PwaProvider';
import { registerServiceWorker } from './pwa/registerSW';
import { applyTheme, readThemePreference } from './pwa/theme';
import { CoachchchDB, Repository } from './storage';

applyTheme(readThemePreference());

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

const repo = new Repository(new CoachchchDB());
const closeDbBeforeReload = () => repo.db.close({ disableAutoOpen: true });

setChunkRecoveryBeforeReload(closeDbBeforeReload);
attachPreloadErrorHandler(window, { beforeReload: closeDbBeforeReload });

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <RepoProvider repo={repo}>
        <SettingsI18nProvider>
          <ErrorBoundary>
            <PwaProvider>
              <LibraryProvider>
                <App />
              </LibraryProvider>
            </PwaProvider>
          </ErrorBoundary>
        </SettingsI18nProvider>
      </RepoProvider>
    </ErrorBoundary>
  </StrictMode>,
);

registerServiceWorker({ beforeReload: closeDbBeforeReload });
