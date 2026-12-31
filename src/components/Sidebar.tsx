import React from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  ListOrdered,
  PlayCircle,
  Plug,
  Plus,
  Sparkles,
  Target,
  Users,
  Zap,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { NavRoute } from '../types';

interface NavItem {
  id: NavRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const CORE_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'day-view', label: 'Day View', icon: CalendarDays },
  { id: 'trades', label: 'Trade View', icon: ListOrdered },
  { id: 'notebook', label: 'Notebook', icon: BookOpen },
  { id: 'reports', label: 'Reports', icon: BarChart3, badge: '50+' },
  { id: 'playbooks', label: 'Playbooks', icon: Target },
  { id: 'replay', label: 'Replay & Backtest', icon: PlayCircle },
  { id: 'progress', label: 'Progress Tracker', icon: CheckSquare },
];

const AI_ITEMS: NavItem[] = [
  { id: 'zella-ai', label: 'Zella AI', icon: Sparkles, badge: 'LIVE' },
  { id: 'integrations', label: 'AI & MCP Sync', icon: Plug },
  { id: 'spaces', label: 'Spaces & Props', icon: Users },
];

export const Sidebar: React.FC = () => {
  const {
    route,
    setRoute,
    setShowAddTradeModal,
    agents,
    aiSettings,
    dhanAutoSyncEnabled,
    dhanNextAutoSync,
  } = useJournal();
  const activeAgents = agents.filter((a) => a.active).length;

  return (
    <aside className="w-[238px] shrink-0 bg-[#141026] text-white flex flex-col h-screen sticky top-0 select-none border-r border-white/5">
      {/* Brand header */}
      <div className="px-5 pt-5 pb-4 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg zella-gradient flex items-center justify-center shadow-lg shadow-purple-900/40 shrink-0">
          <Zap className="w-4 h-4 text-white fill-white" />
        </div>
        <div className="leading-tight">
          <div className="font-display font-bold text-[15px] tracking-tight">
            ZELLA<span className="text-purple-400">JOURNAL</span>
          </div>
          <div className="text-[10px] text-slate-400 tracking-wide uppercase">
            AI Trading Journal
          </div>
        </div>
      </div>

      {/* Add Trade CTA */}
      <div className="px-4 pb-4">
        <button
          onClick={() => setShowAddTradeModal(true)}
          className="w-full py-2.5 px-3 rounded-lg zella-gradient hover:opacity-95 active:scale-[0.99] transition text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-violet-900/35 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Add Trade
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 space-y-5">
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Journal &amp; Analytics
          </div>
          {CORE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setRoute(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#2c2350] text-white shadow-inner'
                    : 'text-slate-300/90 hover:bg-[#211b3b] hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-purple-300' : 'text-slate-400'}`}
                />
                <span className="flex-1 text-left truncate">{item.label}</span>
                {item.badge && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-white/10 text-purple-200">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-0.5">
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            AI &amp; Ecosystem
          </div>
          {AI_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setRoute(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#2c2350] text-white shadow-inner'
                    : 'text-slate-300/90 hover:bg-[#211b3b] hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-pink-300' : 'text-purple-300/80'}`}
                />
                <span className="flex-1 text-left truncate">{item.label}</span>
                {item.badge && (
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/25">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Live AI status card */}
      <div className="p-3 m-3 rounded-xl bg-white/[0.05] border border-white/10 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse-soft" />
          <span>{activeAgents} AI Agents Active</span>
        </div>
        <div className="text-[11px] text-slate-400 flex items-center justify-between">
          <span>
            Engine:{' '}
            <strong className="text-purple-300 font-medium uppercase">
              {aiSettings.provider === 'local' ? 'Local' : aiSettings.provider}
            </strong>
          </span>
          <button
            onClick={() => setRoute('integrations')}
            className="text-purple-300 hover:text-white underline cursor-pointer"
          >
            Config
          </button>
        </div>
        <div className="pt-1.5 border-t border-white/10 text-[10px] flex items-center justify-between font-mono">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className={`w-1.5 h-1.5 rounded-full ${dhanAutoSyncEnabled ? 'bg-emerald-400' : 'bg-slate-500'}`} />
            Dhan 30m
          </span>
          <span className="text-emerald-300 truncate max-w-[110px]" title={dhanAutoSyncEnabled ? `Next auto-sync: ${dhanNextAutoSync}` : 'Auto-sync paused'}>
            {dhanAutoSyncEnabled ? dhanNextAutoSync.replace(' IST', '') : 'Paused'}
          </span>
        </div>
      </div>
    </aside>
  );
};
