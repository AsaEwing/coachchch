// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { I18nProvider } from './i18n';
import { requestPersistentStorage } from './pwa/persist';
import { registerServiceWorker } from './pwa/registerSW';
import { CoachchchDB, Repository } from './storage';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);

registerServiceWorker();

// Startup housekeeping (§6.3, §6.5); failures must never block the UI.
void requestPersistentStorage();
void new Repository(new CoachchchDB()).purgeExpiredTombstones().catch(() => undefined);
