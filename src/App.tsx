// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { lazy, Suspense, type ReactNode } from 'react';
import { Link, Redirect, Route, Switch, useRoute } from 'wouter';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Settings } from './domain/schema/settings';
import { BackupBanner } from './features/app/BackupBanner';
import { DbGuard } from './features/app/DbGuard';
import { Onboarding } from './features/app/Onboarding';
import { useRepo, useStoredSettings } from './features/app/repo';
import { scopeFrom } from './features/export/scope';
import { SessionPage } from './features/sessions/SessionPage';
import { SoloSelfRepair } from './features/trainees/SoloSelfRepair';
import { TraineeForm } from './features/trainees/TraineeForm';
import { TraineeList } from './features/trainees/TraineeList';
import { TraineePage } from './features/trainees/TraineePage';
import { useI18n } from './i18n';
import { IosInstallBanner, IosInstallDialog } from './pwa/IosInstallGuide';
import { SwUpdateBanner } from './pwa/SwUpdateBanner';

// Secondary routes are code-split; home and SessionPage stay eager for <100ms set logging (§12).
// All chunks are precached by Workbox (globPatterns in vite.config.ts) so offline navigation works.
const ExercisesPage = lazy(() =>
  import('./features/exercises/ExercisesPage').then((m) => ({ default: m.ExercisesPage })),
);
const PrintSchedule = lazy(() =>
  import('./features/export/PrintSchedule').then((m) => ({ default: m.PrintSchedule })),
);
const ExerciseTrend = lazy(() =>
  import('./features/progress/ExerciseTrend').then((m) => ({ default: m.ExerciseTrend })),
);
const AnalysisPage = lazy(() =>
  import('./features/analysis/AnalysisPage').then((m) => ({ default: m.AnalysisPage })),
);
const ProgressPage = lazy(() =>
  import('./features/progress/ProgressPage').then((m) => ({ default: m.ProgressPage })),
);
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const OneRmCalculator = lazy(() =>
  import('./features/tools/OneRmCalculator').then((m) => ({ default: m.OneRmCalculator })),
);
const ProgramEditor = lazy(() =>
  import('./features/programs/ProgramEditor').then((m) => ({ default: m.ProgramEditor })),
);
const TemplateList = lazy(() =>
  import('./features/programs/TemplateList').then((m) => ({ default: m.TemplateList })),
);
const ProgramWizardPage = lazy(() =>
  import('./features/programs/wizard/ProgramWizardPage').then((m) => ({
    default: m.ProgramWizardPage,
  })),
);

export const SOURCE_CODE_URL = 'https://github.com/AsaEwing/coachchch';

export default function App() {
  return (
    <DbGuard>
      <AppBody />
    </DbGuard>
  );
}

function AppBody() {
  const settings = useStoredSettings();
  if (settings === undefined) return <div className="min-h-dvh bg-slate-900" />;
  return (
    <div className="flex min-h-dvh flex-col bg-slate-900 text-slate-100">
      <SwUpdateBanner />
      <IosInstallBanner />
      {settings === null ? <Onboarding /> : <Shell settings={settings} />}
      <SourceFooter />
      <IosInstallDialog />
    </div>
  );
}

function SourceFooter() {
  const { t } = useI18n();
  const [isSettings] = useRoute('/settings');
  if (isSettings) return null;
  return (
    <footer className="flex justify-center px-4 py-2 text-sm">
      <a
        href={SOURCE_CODE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-slate-400 underline underline-offset-4 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        {t('footer.sourceCode')}
      </a>
    </footer>
  );
}

function NavLink({ href, children }: { href: string; children: string }) {
  const [active] = useRoute(href === '/' ? '/' : `${href}/*?`);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${active ? 'bg-slate-800 font-semibold text-slate-100' : 'text-slate-300 hover:text-slate-100'}`}
    >
      {children}
    </Link>
  );
}

function Shell({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const coach = settings.mode === 'coach';
  const [isPrint] = useRoute('/programs/:id/print/:kind/:target?');
  const [isSession] = useRoute('/sessions/:id');
  return (
    <>
      {!isSession && (
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-slate-800 bg-slate-900/95 px-3 py-1 backdrop-blur">
          <Link
            href="/"
            className="mr-auto inline-flex min-h-11 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <h1 className="text-lg font-bold tracking-tight">{t('app.name')}</h1>
          </Link>
          <nav aria-label={t('nav.main')} className="flex flex-wrap gap-1">
            {coach && <NavLink href="/">{t('nav.trainees')}</NavLink>}
            <NavLink href="/templates">{t('nav.templates')}</NavLink>
            <NavLink href="/tools/1rm">{t('nav.calculator')}</NavLink>
            <NavLink href="/settings">{t('nav.settings')}</NavLink>
          </nav>
        </header>
      )}
      {!isPrint && !isSession && <BackupBanner settings={settings} />}
      <main className="flex flex-1 flex-col">
        {coach ? <CoachLayout /> : <SoloRoutes settings={settings} />}
      </main>
    </>
  );
}

function ContentRoutes({ home }: { home: ReactNode }) {
  const { t } = useI18n();
  return (
    <Suspense fallback={<p className="p-4 text-slate-400">{t('common.loading')}</p>}>
      <Switch>
        <Route path="/">{home}</Route>
        <Route path="/trainees/new">
          <TraineeForm />
        </Route>
        <Route path="/trainees/:id/edit">{(p) => <TraineeForm traineeId={p.id} />}</Route>
        <Route path="/trainees/:id/analysis">{(p) => <AnalysisPage traineeId={p.id} />}</Route>
        <Route path="/trainees/:id/progress/:exerciseId">
          {(p) => <ExerciseTrend traineeId={p.id} exerciseId={decodeURIComponent(p.exerciseId)} />}
        </Route>
        <Route path="/trainees/:id/progress">{(p) => <ProgressPage traineeId={p.id} />}</Route>
        <Route path="/trainees/:id/programs/wizard">
          {(p) => <ProgramWizardPage traineeId={p.id} />}
        </Route>
        <Route path="/trainees/:id">{(p) => <TraineePage traineeId={p.id} />}</Route>
        <Route path="/programs/:id/print/:kind/:target?">
          {(p) => <PrintSchedule programId={p.id} scope={scopeFrom(p.kind, p.target)} />}
        </Route>
        <Route path="/programs/:id">{(p) => <ProgramEditor programId={p.id} />}</Route>
        <Route path="/sessions/:id">{(p) => <SessionPage sessionId={p.id} />}</Route>
        <Route path="/tools/1rm">
          <OneRmCalculator />
        </Route>
        <Route path="/templates/wizard">
          <ProgramWizardPage traineeId={null} />
        </Route>
        <Route path="/templates">
          <TemplateList />
        </Route>
        <Route path="/exercises">
          <ExercisesPage />
        </Route>
        <Route path="/settings">
          <SettingsPage />
        </Route>
        <Route>
          <Redirect to="/" />
        </Route>
      </Switch>
    </Suspense>
  );
}

/** Phones: list or content. Tablets and desktops: list on the left, content on the right (§12). */
function CoachLayout() {
  const { t } = useI18n();
  const [isHome] = useRoute('/');
  const [isTemplates] = useRoute('/templates/*?');
  const [isTools] = useRoute('/tools/*?');
  const [isSettings] = useRoute('/settings');
  const [isExercises] = useRoute('/exercises');
  const [isPrint] = useRoute('/programs/:id/print/:kind/:target?');
  const showList = !isTemplates && !isTools && !isSettings && !isExercises && !isPrint;
  return (
    <div className="flex flex-1 md:grid md:grid-cols-[20rem_minmax(0,1fr)]">
      {showList && (
        <aside
          className={`${isHome ? 'flex' : 'hidden md:flex'} w-full flex-col border-slate-800 md:border-r`}
        >
          <TraineeList />
        </aside>
      )}
      <section
        className={`${isHome ? 'hidden md:block' : 'block'} min-w-0 flex-1 ${showList ? '' : 'md:col-span-2'}`}
      >
        <ContentRoutes home={<p className="p-6 text-slate-400">{t('trainee.selectPrompt')}</p>} />
      </section>
    </div>
  );
}

/** Solo mode has one trainee: yourself (§4.1). */
function SoloRoutes({ settings }: { settings: Settings }) {
  const repo = useRepo();
  const self = useLiveQuery(async () => {
    const all = await repo.list('trainees');
    return all.find((x) => !x.archived) ?? all[0] ?? null;
  }, [repo]);
  const home =
    self === undefined ? null : self ? (
      <Redirect to={`/trainees/${self.id}`} replace />
    ) : (
      <SoloSelfRepair settings={settings} />
    );
  return (
    <section className="mx-auto w-full max-w-3xl min-w-0 flex-1">
      <ContentRoutes home={home} />
    </section>
  );
}
