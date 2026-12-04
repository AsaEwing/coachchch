// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useI18n } from './i18n';

export const SOURCE_CODE_URL = 'https://github.com/AsaEwing/coachchch';

export default function App() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col bg-slate-900 text-slate-100">
      <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <h1 className="text-4xl font-bold tracking-tight">{t('app.name')}</h1>
        <p className="text-lg text-slate-300">{t('app.tagline')}</p>
      </main>
      <footer className="flex justify-center px-4 py-4 text-sm">
        <a
          href={SOURCE_CODE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-slate-300 underline underline-offset-4 hover:text-white"
        >
          {t('footer.sourceCode')}
        </a>
      </footer>
    </div>
  );
}
