import React from 'react';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { JournalProvider, useJournal } from './context/JournalContext';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { AddTradeModal } from './components/AddTradeModal';
import { TradeDetailDrawer } from './components/TradeDetailDrawer';
import { CopilotDrawer } from './components/CopilotDrawer';
import { DashboardPage } from './pages/DashboardPage';
import { DayViewPage } from './pages/DayViewPage';
import { TradesPage } from './pages/TradesPage';
import { NotebookPage } from './pages/NotebookPage';
import { ReportsPage } from './pages/ReportsPage';
import { PlaybooksPage } from './pages/PlaybooksPage';
import { ReplayBacktestPage } from './pages/ReplayBacktestPage';
import { ProgressTrackerPage } from './pages/ProgressTrackerPage';
import { ZellaAIPage } from './pages/ZellaAIPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { SpacesPropsPage } from './pages/SpacesPropsPage';

const AppShell: React.FC = () => {
  const { route, toasts } = useJournal();

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage />;
      case 'day-view':
        return <DayViewPage />;
      case 'trades':
        return <TradesPage />;
      case 'notebook':
        return <NotebookPage />;
      case 'reports':
        return <ReportsPage />;
      case 'playbooks':
        return <PlaybooksPage />;
      case 'replay':
        return <ReplayBacktestPage />;
      case 'progress':
        return <ProgressTrackerPage />;
      case 'zella-ai':
        return <ZellaAIPage />;
      case 'integrations':
        return <IntegrationsPage />;
      case 'spaces':
        return <SpacesPropsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#f6f5fb] text-[#111322]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>

      {/* Global Overlays */}
      <AddTradeModal />
      <TradeDetailDrawer />
      <CopilotDrawer />

      {/* Toast stack */}
      <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141026] text-white text-xs font-medium shadow-xl border border-white/10"
          >
            {t.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : t.kind === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export function App() {
  return (
    <JournalProvider>
      <AppShell />
    </JournalProvider>
  );
}

export default App;
