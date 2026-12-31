import React from 'react';
import {
  Eye,
  EyeOff,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { DateRangeKey, NavRoute } from '../types';

const ROUTE_TITLES: Record<NavRoute, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Performance snapshot & calendar hub' },
  'day-view': { title: 'Day View', subtitle: 'Daily journal, Start My Day & AI Session Review' },
  trades: { title: 'Trade View', subtitle: 'Searchable trade log, execution detail & bulk actions' },
  notebook: { title: 'Notebook', subtitle: 'Pre-market plans, reviews & strategy research' },
  reports: { title: 'Reports', subtitle: '50+ metric breakdowns, heatmaps & what-if simulator' },
  playbooks: { title: 'Playbooks', subtitle: 'Rule checklists & setup expectancy tracking' },
  replay: { title: 'Trade Replay & Backtest', subtitle: 'Tick-by-tick replay & plain-English BT-04 lab' },
  progress: { title: 'Progress Tracker', subtitle: 'Automated daily rules & habit streak grid' },
  'zella-ai': { title: 'Zella AI', subtitle: 'Context-aware coach & 5 autonomous trading agents' },
  integrations: { title: 'AI & MCP Integrations', subtitle: 'BYOK LLM keys, local MCP server & broker sync' },
  spaces: { title: 'Spaces & Prop Firms', subtitle: 'Prop drawdown guardrails & mentor sharing' },
};

const DATE_RANGES: DateRangeKey[] = ['7D', '30D', '90D', 'YTD', 'ALL'];

export const Topbar: React.FC = () => {
  const {
    route,
    accounts,
    selectedAccountId,
    setSelectedAccountId,
    dateRange,
    setDateRange,
    hideAmounts,
    setHideAmounts,
    syncBroker,
    setShowCopilotDrawer,
  } = useJournal();

  const meta = ROUTE_TITLES[route];

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#e7e5f2] px-6 h-[64px] flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display font-bold text-lg text-[#111322] leading-tight truncate">
          {meta.title}
        </h1>
        <p className="text-[11px] text-[#646880] truncate">{meta.subtitle}</p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {/* Account selector */}
        <div className="relative flex items-center bg-[#f6f5fb] border border-[#e7e5f2] rounded-lg px-2.5 py-1.5">
          <Wallet className="w-3.5 h-3.5 text-[#6d3df5] mr-1.5 shrink-0" />
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="bg-transparent text-xs font-semibold text-[#111322] outline-none pr-2 cursor-pointer"
          >
            <option value="ALL">All Accounts ({accounts.length})</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} · {acc.broker}
              </option>
            ))}
          </select>
        </div>

        {/* Date range selector */}
        <div className="hidden lg:flex items-center bg-[#f6f5fb] border border-[#e7e5f2] rounded-lg p-0.5">
          {DATE_RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setDateRange(r)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                dateRange === r
                  ? 'bg-white text-[#6d3df5] shadow-sm'
                  : 'text-[#646880] hover:text-[#111322]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {/* Privacy hide amounts toggle */}
        <button
          onClick={() => setHideAmounts(!hideAmounts)}
          title={hideAmounts ? 'Show dollar amounts' : 'Hide dollar amounts (Mentor privacy)'}
          className={`p-2 rounded-lg border transition cursor-pointer ${
            hideAmounts
              ? 'bg-violet-50 border-violet-300 text-[#6d3df5]'
              : 'bg-white border-[#e7e5f2] text-[#646880] hover:text-[#111322]'
          }`}
        >
          {hideAmounts ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>

        {/* Sync broker */}
        <button
          onClick={() => syncBroker(selectedAccountId === 'ALL' ? undefined : selectedAccountId)}
          title="Pull latest executions via Auto-Sync"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e7e5f2] bg-white hover:bg-[#f6f5fb] text-xs font-semibold text-[#111322] transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#6d3df5]" />
          Sync
        </button>

        {/* Ask Zella AI button */}
        <button
          onClick={() => setShowCopilotDrawer(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141026] hover:bg-[#211b3b] text-white text-xs font-semibold transition shadow-sm cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-pink-400" />
          <span>Ask Zella</span>
          <kbd className="hidden md:inline-block ml-1 px-1.5 py-0.5 text-[10px] font-mono bg-white/10 rounded text-slate-300">
            ⌘K
          </kbd>
        </button>
      </div>
    </header>
  );
};
