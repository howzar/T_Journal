import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import {
  computeDailyMap,
  computeEquitySeries,
  computePlaybookStats,
  formatCurrency,
  formatPct,
} from '../utils/analytics';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const DashboardPage: React.FC = () => {
  const {
    filteredTrades,
    trades,
    playbooks,
    stats,
    hideAmounts,
    setRoute,
    setSelectedDate,
    setSelectedTradeId,
    setShowCopilotDrawer,
    syncBroker,
  } = useJournal();

  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11); // December (0-indexed)

  const equitySeries = useMemo(() => computeEquitySeries(filteredTrades), [filteredTrades]);
  const dailyMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDailyMap>[number]>();
    for (const d of computeDailyMap(trades)) map.set(d.date, d);
    return map;
  }, [trades]);

  const playbookStats = useMemo(
    () => computePlaybookStats(filteredTrades, playbooks).sort((a, b) => b.stats.netPnl - a.stats.netPnl),
    [filteredTrades, playbooks]
  );

  const top2Pnl = (playbookStats[0]?.stats.netPnl ?? 0) + (playbookStats[1]?.stats.netPnl ?? 0);
  const otherPnl = stats.netPnl - top2Pnl;

  const radarData = [
    { metric: 'Win %', value: stats.zellaBreakdown.winRateScore },
    { metric: 'Profit Factor', value: stats.zellaBreakdown.profitFactorScore },
    { metric: 'Avg W/L', value: stats.zellaBreakdown.avgWinLossScore },
    { metric: 'Max DD', value: stats.zellaBreakdown.maxDrawdownScore },
    { metric: 'Recovery', value: stats.zellaBreakdown.recoveryScore },
    { metric: 'Consistency', value: stats.zellaBreakdown.consistencyScore },
  ];

  const scoreLabel =
    stats.zellaScore >= 80 ? 'GREAT' : stats.zellaScore >= 65 ? 'SOLID' : stats.zellaScore >= 50 ? 'DEVELOPING' : 'FOCUS';

  // Calendar matrix with weekly summaries
  const firstDayDow = new Date(Date.UTC(calYear, calMonth, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
  const weeks: Array<{
    cells: Array<{ day: number | null; dateStr: string | null }>;
    weekPnl: number;
    weekDays: number;
  }> = [];
  let cursor = 1 - firstDayDow;
  while (cursor <= daysInMonth) {
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    let weekPnl = 0;
    let weekDays = 0;
    for (let d = 0; d < 7; d++) {
      if (cursor >= 1 && cursor <= daysInMonth) {
        const ds = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(cursor).padStart(2, '0')}`;
        cells.push({ day: cursor, dateStr: ds });
        const rec = dailyMap.get(ds);
        if (rec) {
          weekPnl += rec.netPnl;
          weekDays++;
        }
      } else {
        cells.push({ day: null, dateStr: null });
      }
      cursor++;
    }
    weeks.push({ cells, weekPnl, weekDays });
  }

  const monthPnl = weeks.reduce((s, w) => s + w.weekPnl, 0);
  const monthDays = weeks.reduce((s, w) => s + w.weekDays, 0);

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else setCalMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else setCalMonth((m) => m + 1);
  };

  const winLossBarPct =
    stats.avgWin + stats.avgLoss > 0
      ? Math.round((stats.avgWin / (stats.avgWin + stats.avgLoss)) * 100)
      : 50;

  return (
    <div className="space-y-5">
      {/* Zella AI Top Insight Banner */}
      <div className="rounded-2xl bg-[#141026] text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-purple-500/20 shadow-lg shadow-purple-950/10">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-xl zella-gradient flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="text-xs leading-relaxed">
            <span className="font-semibold text-purple-300 uppercase tracking-wide text-[10px] mr-2">
              Zella AI Insight
            </span>
            {stats.totalTrades === 0 ? (
              <span className="text-slate-100">
                Your journal is clean and ready for <strong>DhanHQ v2</strong> trades. Connect your token in <strong>.env</strong> and click <strong>Sync Dhan Trades</strong> to pull real executions.
              </span>
            ) : (
              <span className="text-slate-100">
                Your top 2 setups (
                <strong>{playbookStats[0]?.playbook.name.split(' (')[0]}</strong> &amp;{' '}
                <strong>{playbookStats[1]?.playbook.name.split(' (')[0]}</strong>) generated{' '}
                <strong className="text-emerald-400 font-mono">
                  {formatCurrency(top2Pnl, hideAmounts, true)}
                </strong>{' '}
                — all other setups netted{' '}
                <strong className={`font-mono ${otherPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatCurrency(otherPnl, hideAmounts, true)}
                </strong>
                .
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => (stats.totalTrades === 0 ? syncBroker() : setShowCopilotDrawer(true))}
          className="shrink-0 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
        >
          {stats.totalTrades === 0 ? 'Sync Dhan Trades' : 'Ask Zella why'}
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="zella-card p-4">
          <div className="text-[11px] font-semibold text-[#646880] flex items-center justify-between">
            <span>Net P&amp;L</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#f6f5fb] text-[#646880]">
              {stats.totalTrades} trades
            </span>
          </div>
          <div
            className={`font-display font-bold text-2xl font-mono font-tabular mt-2 flex items-center gap-1.5 ${
              stats.netPnl >= 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'
            }`}
          >
            {formatCurrency(stats.netPnl, hideAmounts, true)}
            {stats.netPnl >= 0 ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
          </div>
          <div className="text-[11px] text-[#646880] mt-1 font-mono">
            Avg {formatCurrency(stats.avgDailyPnl, hideAmounts, true)} / day
          </div>
        </div>

        <div className="zella-card p-4">
          <div className="text-[11px] font-semibold text-[#646880]">Trade Win %</div>
          <div className="font-display font-bold text-2xl font-mono font-tabular text-[#111322] mt-2">
            {formatPct(stats.winRate)}
          </div>
          <div className="flex items-center gap-1.5 mt-2 text-[10px] font-mono">
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-semibold">
              {stats.winners}W
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
              {stats.breakeven}BE
            </span>
            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
              {stats.losers}L
            </span>
          </div>
        </div>

        <div className="zella-card p-4">
          <div className="text-[11px] font-semibold text-[#646880]">Profit Factor</div>
          <div className="font-display font-bold text-2xl font-mono font-tabular text-[#111322] mt-2">
            {stats.profitFactor.toFixed(2)}
          </div>
          <div className="w-full h-1.5 rounded-full bg-rose-100 mt-3 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${Math.min(100, (stats.profitFactor / 3) * 100)}%` }}
            />
          </div>
        </div>

        <div className="zella-card p-4">
          <div className="text-[11px] font-semibold text-[#646880]">Day Win %</div>
          <div className="font-display font-bold text-2xl font-mono font-tabular text-[#111322] mt-2">
            {formatPct(stats.dayWinRate)}
          </div>
          <div className="text-[11px] text-[#646880] mt-1 font-mono">
            {stats.winningDays} green / {stats.losingDays} red days
          </div>
        </div>

        <div className="zella-card p-4">
          <div className="text-[11px] font-semibold text-[#646880]">Avg Win / Loss</div>
          <div className="font-display font-bold text-2xl font-mono font-tabular text-[#111322] mt-2">
            {stats.avgWinLossRatio.toFixed(2)}x
          </div>
          <div className="mt-2">
            <div className="w-full h-2 rounded-full bg-rose-500 overflow-hidden flex">
              <div className="h-full bg-emerald-500" style={{ width: `${winLossBarPct}%` }} />
            </div>
            <div className="flex justify-between text-[10px] font-mono mt-1">
              <span className="text-emerald-700 font-semibold">{formatCurrency(stats.avgWin, hideAmounts)}</span>
              <span className="text-rose-700 font-semibold">-{formatCurrency(stats.avgLoss, hideAmounts)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row: Zella Score + Cumulative P&L + Daily P&L */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Zella Score Radar */}
        <div className="zella-card p-4 lg:col-span-4 flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <div>
              <h3 className="font-display font-bold text-sm text-[#111322]">Zella Score</h3>
              <p className="text-[11px] text-[#646880]">Composite edge &amp; discipline index</p>
            </div>
            <div className="text-right">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  stats.zellaScore >= 75
                    ? 'bg-emerald-100 text-emerald-700'
                    : stats.zellaScore >= 55
                    ? 'bg-violet-100 text-violet-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {scoreLabel}
              </span>
              <div className="font-display font-bold text-xl font-mono text-[#111322] mt-0.5">
                {stats.zellaScore.toFixed(2)}
              </div>
            </div>
          </div>
          <div className="h-[235px] w-full min-w-0 overflow-hidden">
            <ResponsiveContainer width="100%" height={235}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="#e7e5f2" />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: '#646880' }} />
                <Radar
                  dataKey="value"
                  stroke="#6d3df5"
                  fill="#852df9"
                  fillOpacity={0.28}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Tooltip
                  formatter={(v: number) => [`${v} / 100`, 'Score']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e7e5f2', fontSize: 12 }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cumulative P&L */}
        <div className="zella-card p-4 lg:col-span-4 flex flex-col">
          <div className="mb-2">
            <h3 className="font-display font-bold text-sm text-[#111322]">Daily Net Cumulative P&amp;L</h3>
            <p className="text-[11px] text-[#646880]">Equity curve across selected range</p>
          </div>
          <div className="h-[235px] w-full min-w-0 overflow-hidden">
            <ResponsiveContainer width="100%" height={235}>
              <AreaChart data={equitySeries}>
                <defs>
                  <linearGradient id="pnlGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6d3df5" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6d3df5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#646880' }} />
                <YAxis tick={{ fontSize: 10, fill: '#646880' }} tickFormatter={(v) => (hideAmounts ? '••' : `₹${v}`)} />
                <Tooltip
                  formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Cumulative P&L']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e7e5f2', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="cumulativePnl" stroke="#6d3df5" strokeWidth={2.2} fill="url(#pnlGrad)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily Net P&L Bars */}
        <div className="zella-card p-4 lg:col-span-4 flex flex-col">
          <div className="mb-2">
            <h3 className="font-display font-bold text-sm text-[#111322]">Net Daily P&amp;L</h3>
            <p className="text-[11px] text-[#646880]">Green vs. red session distribution</p>
          </div>
          <div className="h-[235px] w-full min-w-0 overflow-hidden">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={equitySeries.slice(-24)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#646880' }} />
                <YAxis tick={{ fontSize: 10, fill: '#646880' }} tickFormatter={(v) => (hideAmounts ? '••' : `₹${v}`)} />
                <Tooltip
                  formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Day P&L']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e7e5f2', fontSize: 12 }}
                />
                <Bar dataKey="dailyPnl" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {equitySeries.slice(-24).map((entry, idx) => (
                    <Cell key={idx} fill={entry.dailyPnl >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Calendar + Recent Trades */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Monthly Trading Calendar */}
        <div className="zella-card p-5 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <button onClick={prevMonth} className="p-1.5 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h3 className="font-display font-bold text-base text-[#111322] min-w-[155px] text-center">
                {MONTH_NAMES[calMonth]} {calYear}
              </h3>
              <button onClick={nextMonth} className="p-1.5 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-semibold flex items-center gap-2">
              <span className="text-[#646880]">Monthly stats:</span>
              <span className={`font-mono font-bold px-2 py-0.5 rounded-full ${monthPnl >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                {formatCurrency(monthPnl, hideAmounts, true)}
              </span>
              <span className="text-[#646880] font-mono">{monthDays} days</span>
            </div>
          </div>

          <div className="grid grid-cols-8 gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#646880] mb-1.5">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Week'].map((d) => (
              <div key={d} className="text-center py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            {weeks.map((week, wi) => (
              <div key={wi} className="grid grid-cols-8 gap-1.5">
                {week.cells.map((cell, ci) => {
                  const rec = cell.dateStr ? dailyMap.get(cell.dateStr) : undefined;
                  const winPct =
                    rec && rec.wins + rec.losses > 0
                      ? Math.round((rec.wins / (rec.wins + rec.losses)) * 100)
                      : 0;
                  return (
                    <button
                      key={ci}
                      disabled={!cell.dateStr}
                      onClick={() => {
                        if (cell.dateStr) {
                          setSelectedDate(cell.dateStr);
                          setRoute('day-view');
                        }
                      }}
                      className={`min-h-[68px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition ${
                        !cell.day
                          ? 'bg-transparent border-transparent cursor-default'
                          : !rec
                          ? 'bg-[#faf9fe] border-[#efedf7] hover:border-violet-200 cursor-pointer'
                          : rec.netPnl >= 0
                          ? 'bg-[#e8f8ef] border-emerald-200 hover:border-emerald-400 cursor-pointer'
                          : 'bg-[#fdecec] border-rose-200 hover:border-rose-400 cursor-pointer'
                      }`}
                    >
                      {cell.day && (
                        <span className="text-[10px] font-semibold text-[#646880] self-end">
                          {cell.day}
                        </span>
                      )}
                      {rec && (
                        <div>
                          <div
                            className={`text-[11px] font-mono font-bold leading-tight ${
                              rec.netPnl >= 0 ? 'text-emerald-800' : 'text-rose-800'
                            }`}
                          >
                            {formatCurrency(rec.netPnl, hideAmounts, true)}
                          </div>
                          <div className="text-[9px] text-[#646880] font-mono">
                            {rec.trades.length}t · {winPct}%
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
                {/* Weekly summary column */}
                <div className="min-h-[68px] p-1.5 rounded-lg border border-[#e7e5f2] bg-[#f6f5fb] flex flex-col justify-center items-center text-center">
                  <div className="text-[9px] text-[#646880] font-semibold">W{wi + 1}</div>
                  <div
                    className={`text-[11px] font-mono font-bold ${
                      week.weekDays === 0
                        ? 'text-slate-400'
                        : week.weekPnl >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {week.weekDays === 0 ? '—' : formatCurrency(week.weekPnl, hideAmounts, true)}
                  </div>
                  {week.weekDays > 0 && (
                    <div className="text-[9px] text-[#646880]">{week.weekDays}d</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Trades */}
        <div className="zella-card p-5 xl:col-span-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold text-sm text-[#111322]">Recent Trades</h3>
            <button
              onClick={() => setRoute('trades')}
              className="text-xs font-semibold text-[#6d3df5] hover:underline cursor-pointer"
            >
              View all →
            </button>
          </div>
          <div className="divide-y divide-[#f0eef8] flex-1">
            {filteredTrades.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-[#646880]">No trades yet — only real Dhan trades will appear here.</p>
                <button
                  onClick={() => setRoute('integrations')}
                  className="text-xs font-semibold text-[#6d3df5] hover:underline cursor-pointer"
                >
                  Open DhanHQ v2 Sync →
                </button>
              </div>
            ) : (
              filteredTrades.slice(0, 8).map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedTradeId(t.id)}
                className="w-full py-2.5 flex items-center justify-between hover:bg-[#faf9fe] px-1.5 rounded-lg transition text-left cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-xs text-[#111322]">{t.symbol}</span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        t.side === 'LONG' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {t.side}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#646880] font-mono mt-0.5">
                    {t.entryTime.slice(5, 10)} · {t.entryTime.slice(11, 16)} ET
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`font-mono font-bold text-xs ${
                      t.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(t.netPnl, hideAmounts, true)}
                  </div>
                  <div className="text-[10px] font-mono text-[#646880]">
                    {t.rMultiple >= 0 ? '+' : ''}
                    {t.rMultiple.toFixed(2)}R
                  </div>
                </div>
              </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
