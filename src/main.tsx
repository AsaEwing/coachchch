// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { RepoProvider } from './features/app/RepoProvider';
import { LibraryProvider } from './features/exercises/LibraryProvider';
import { I18nProvider } from './i18n';
import { requestPersistentStorage } from './pwa/persist';
import { registerServiceWorker } from './pwa/registerSW';
import { CoachchchDB, Repository } from './storage';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

const repo = new Repository(new CoachchchDB());

createRoot(root).render(
  <StrictMode>
    <RepoProvider repo={repo}>
      <I18nProvider>
        <LibraryProvider>
          <App />
        </LibraryProvider>
      </I18nProvider>
    </RepoProvider>
  </StrictMode>,
);

registerServiceWorker();

// Startup housekeeping (§6.3, §6.5); failures must never block the UI.
void requestPersistentStorage();
void repo.purgeExpiredTombstones().catch(() => undefined);
