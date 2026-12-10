// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { Suspense, type ReactNode } from 'react';
import { Link, Redirect, Route, Switch, useRoute } from 'wouter';
import type { Settings } from './domain/schema/settings';
import { BackupBanner } from './features/app/BackupBanner';
import { DbGuard } from './features/app/DbGuard';
import { ErrorBoundary } from './features/app/ErrorBoundary';
import { Onboarding } from './features/app/Onboarding';
import { useSoloTrainee, useStoredSettings } from './features/app/repo';
import { scopeFrom } from './features/export/scope';
import { SessionPage } from './features/sessions/SessionPage';
import { SoloProgramsPage } from './features/solo/SoloProgramsPage';
import { TodayPage } from './features/solo/TodayPage';
import { SoloSelfRepair } from './features/trainees/SoloSelfRepair';
import { TraineeForm } from './features/trainees/TraineeForm';
import { TraineeList } from './features/trainees/TraineeList';
import { TraineePage } from './features/trainees/TraineePage';
import { useI18n } from './i18n';
import { lazyWithRecovery } from './pwa/chunk-recovery';
import { IosInstallBanner, IosInstallDialog } from './pwa/IosInstallGuide';
import { SwUpdateBanner } from './pwa/SwUpdateBanner';
import { BottomNav } from './ui/BottomNav';

// Secondary routes are code-split; home, TodayPage and SessionPage stay eager for <100ms set logging (§12).
// All chunks are precached by Workbox (globPatterns in vite.config.ts) so offline navigation works.
const ExercisesPage = lazyWithRecovery(() =>
  import('./features/exercises/ExercisesPage').then((m) => ({ default: m.ExercisesPage })),
);
const ExerciseDetailPage = lazyWithRecovery(() =>
  import('./features/exercises/ExerciseDetailPage').then((m) => ({
    default: m.ExerciseDetailPage,
  })),
);
const MergeCustomExercisePage = lazyWithRecovery(() =>
  import('./features/exercises/MergeCustomExercisePage').then((m) => ({
    default: m.MergeCustomExercisePage,
  })),
);
const PrintSchedule = lazyWithRecovery(() =>
  import('./features/export/PrintSchedule').then((m) => ({ default: m.PrintSchedule })),
);
const ExerciseTrend = lazyWithRecovery(() =>
  import('./features/progress/ExerciseTrend').then((m) => ({ default: m.ExerciseTrend })),
);
const AnalysisPage = lazyWithRecovery(() =>
  import('./features/analysis/AnalysisPage').then((m) => ({ default: m.AnalysisPage })),
);
const ProgressPage = lazyWithRecovery(() =>
  import('./features/progress/ProgressPage').then((m) => ({ default: m.ProgressPage })),
);
const SettingsPage = lazyWithRecovery(() =>
  import('./features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const OneRmCalculator = lazyWithRecovery(() =>
  import('./features/tools/OneRmCalculator').then((m) => ({ default: m.OneRmCalculator })),
);
const ProgramEditor = lazyWithRecovery(() =>
  import('./features/programs/ProgramEditor').then((m) => ({ default: m.ProgramEditor })),
);
const TemplateList = lazyWithRecovery(() =>
  import('./features/programs/TemplateList').then((m) => ({ default: m.TemplateList })),
);
const ProgramWizardPage = lazyWithRecovery(() =>
  import('./features/programs/wizard/ProgramWizardPage').then((m) => ({
    default: m.ProgramWizardPage,
  })),
);
const TextImportPage = lazyWithRecovery(() =>
  import('./features/import-text/TextImportPage').then((m) => ({
    default: m.TextImportPage,
  })),
);
const ExerciseReportPage = lazyWithRecovery(() =>
  import('./features/exercise-report/ExerciseReportPage').then((m) => ({
    default: m.ExerciseReportPage,
  })),
);

export const SOURCE_CODE_URL = 'https://github.com/AsaEwing/coachchch';

export default function App() {
  return (
    <ErrorBoundary>
      <DbGuard>
        <AppBody />
      </DbGuard>
    </ErrorBoundary>
  );
}

function AppBody() {
  const { t } = useI18n();
  const settings = useStoredSettings();
  if (settings === undefined) {
    return (
      <main
        role="status"
        className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-4 text-sm text-[var(--muted)]"
      >
        {t('common.loading')}
      </main>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col bg-slate-900 text-slate-100">
      <SwUpdateBanner />
      <IosInstallBanner />
      {settings === null ? (
        <>
          <Onboarding />
          <SourceFooter padded={false} />
        </>
      ) : (
        <Shell settings={settings} />
      )}
      <IosInstallDialog />
    </div>
  );
}

function SourceFooter({ padded }: { padded: boolean }) {
  const { t } = useI18n();
  const [isSettings] = useRoute('/settings/*?');
  const [isSession] = useRoute('/sessions/:id');
  const [isPrint] = useRoute('/programs/:id/print/:kind/:target?');
  if (isSettings || isPrint) return null;
  return (
    <footer
      className={`flex justify-center px-4 py-2 text-sm ${
        padded && !isSession ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]' : ''
      }`}
    >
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

function Shell({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const coach = settings.mode === 'coach';
  const soloTrainee = useSoloTrainee();
  const [isPrint] = useRoute('/programs/:id/print/:kind/:target?');
  const [isSession] = useRoute('/sessions/:id');
  const [isSettings] = useRoute('/settings/*?');
  const showChrome = !isSession && !isPrint;

  return (
    <>
      {showChrome && (
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-[var(--line)] bg-[var(--bg)]/95 px-4 py-1 backdrop-blur">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <h1 className="text-lg font-bold tracking-tight">{t('app.name')}</h1>
          </Link>
        </header>
      )}
      {showChrome && <BackupBanner settings={settings} />}
      <main
        className={`flex flex-1 flex-col ${
          showChrome && isSettings ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]' : ''
        }`}
      >
        <MainLayout settings={settings} />
      </main>
      <SourceFooter padded={showChrome} />
      {showChrome && (
        <BottomNav mode={coach ? 'coach' : 'solo'} soloTraineeId={soloTrainee?.id ?? null} />
      )}
    </>
  );
}

function ContentRoutes({
  home,
  soloPrograms,
  soloAnalysis,
}: {
  home: ReactNode;
  soloPrograms?: ReactNode;
  soloAnalysis?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Suspense fallback={<p className="p-4 text-slate-400">{t('common.loading')}</p>}>
      <Switch>
        <Route path="/">{home}</Route>
        {soloPrograms && <Route path="/programs">{soloPrograms}</Route>}
        {soloAnalysis && <Route path="/analysis">{soloAnalysis}</Route>}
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
        <Route path="/exercises/:id/merge">
          {(p) => <MergeCustomExercisePage exerciseId={decodeURIComponent(p.id)} />}
        </Route>
        <Route path="/exercises/:id">
          {(p) => <ExerciseDetailPage exerciseId={decodeURIComponent(p.id)} />}
        </Route>
        <Route path="/exercises">
          <ExercisesPage />
        </Route>
        <Route path="/settings/import-text">
          <TextImportPage />
        </Route>
        <Route path="/settings/exercise-report">
          <ExerciseReportPage />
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

/**
 * Shared main layout for both coach and solo modes (§4.1, §12, M13).
 * Keeping ContentRoutes at a stable tree position avoids unmounting SettingsPage
 * when toggling between coach and solo modes.
 */
function MainLayout({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const coach = settings.mode === 'coach';
  const self = useSoloTrainee();
  const [isHome] = useRoute('/');
  const [isTemplates] = useRoute('/templates/*?');
  const [isTools] = useRoute('/tools/*?');
  const [isSettings] = useRoute('/settings/*?');
  const [isExercises] = useRoute('/exercises/*?');
  const [isPrint] = useRoute('/programs/:id/print/:kind/:target?');
  const showList = coach && !isTemplates && !isTools && !isSettings && !isExercises && !isPrint;

  const home = coach ? (
    <p className="p-6 text-slate-400">{t('trainee.selectPrompt')}</p>
  ) : (
    <TodayPage settings={settings} />
  );
  const soloPrograms = coach ? undefined : <SoloProgramsPage settings={settings} />;
  const soloAnalysis = coach ? undefined : self === undefined ? null : self ? (
    <Redirect to={`/trainees/${self.id}/analysis`} replace />
  ) : (
    <SoloSelfRepair settings={settings} />
  );

  return (
    <div
      className={coach ? 'flex flex-1 md:grid md:grid-cols-[20rem_minmax(0,1fr)]' : 'flex flex-1'}
    >
      {showList && (
        <aside
          className={`${isHome ? 'flex' : 'hidden md:flex'} w-full flex-col border-slate-800 md:border-r`}
        >
          <TraineeList />
        </aside>
      )}
      <section
        className={
          coach
            ? `${isHome ? 'hidden md:block' : 'block'} min-w-0 flex-1 ${showList ? '' : 'md:col-span-2'}`
            : 'mx-auto w-full max-w-3xl min-w-0 flex-1'
        }
      >
        <ContentRoutes home={home} soloPrograms={soloPrograms} soloAnalysis={soloAnalysis} />
      </section>
    </div>
  );
}
