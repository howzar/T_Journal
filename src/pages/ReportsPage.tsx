import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { useJournal } from '../context/JournalContext';
import {
  computeEquitySeries,
  computePlaybookStats,
  computeStats,
  formatCurrency,
  formatDuration,
  formatPct,
  getTradeHoldMinutes,
  getTradeHour,
} from '../utils/analytics';

type ReportTab =
  | 'overview'
  | 'days-times'
  | 'instruments'
  | 'setups'
  | 'mistakes'
  | 'duration'
  | 'risk'
  | 'what-if';

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'overview', label: 'Overview (25+ Metrics)' },
  { id: 'days-times', label: 'Days & Times' },
  { id: 'instruments', label: 'Instruments' },
  { id: 'setups', label: 'Setups' },
  { id: 'mistakes', label: 'Tags & Mistakes' },
  { id: 'duration', label: 'Hold Duration' },
  { id: 'risk', label: 'Risk (MAE/MFE)' },
  { id: 'what-if', label: 'What-If Simulator' },
];

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ReportsPage: React.FC = () => {
  const { filteredTrades, playbooks, stats, hideAmounts } = useJournal();
  const [tab, setTab] = useState<ReportTab>('overview');

  // What-if toggles
  const [skipEarlyFade, setSkipEarlyFade] = useState(true);
  const [skipFriAfternoon, setSkipFriAfternoon] = useState(true);
  const [skipRevenge, setSkipRevenge] = useState(true);
  const [skipOversized, setSkipOversized] = useState(false);

  const equitySeries = useMemo(() => computeEquitySeries(filteredTrades), [filteredTrades]);
  const pbStats = useMemo(
    () => computePlaybookStats(filteredTrades, playbooks).sort((a, b) => b.stats.netPnl - a.stats.netPnl),
    [filteredTrades, playbooks]
  );

  // Day of week & Hour of day
  const byDow = useMemo(() => {
    return [1, 2, 3, 4, 5].map((dow) => {
      const ts = filteredTrades.filter((t) => new Date(t.entryTime).getUTCDay() === dow);
      const s = computeStats(ts);
      return { day: DOW_LABELS[dow], netPnl: Math.round(s.netPnl), trades: s.totalTrades, winRate: s.winRate };
    });
  }, [filteredTrades]);

  const byHour = useMemo(() => {
    return [9, 10, 11, 12, 13, 14, 15].map((h) => {
      const ts = filteredTrades.filter((t) => getTradeHour(t) === h);
      const s = computeStats(ts);
      return { hour: `${h}:00`, netPnl: Math.round(s.netPnl), trades: s.totalTrades, winRate: s.winRate };
    });
  }, [filteredTrades]);

  const heatmap = useMemo(() => {
    return [1, 2, 3, 4, 5].map((dow) => ({
      day: DOW_LABELS[dow],
      cells: [9, 10, 11, 12, 13, 14, 15].map((h) => {
        const ts = filteredTrades.filter((t) => new Date(t.entryTime).getUTCDay() === dow && getTradeHour(t) === h);
        const pnl = ts.reduce((s, t) => s + t.netPnl, 0);
        return { hour: h, count: ts.length, pnl };
      }),
    }));
  }, [filteredTrades]);

  // Instruments
  const bySymbol = useMemo(() => {
    const map = new Map<string, typeof filteredTrades>();
    for (const t of filteredTrades) {
      map.set(t.symbol, [...(map.get(t.symbol) ?? []), t]);
    }
    return Array.from(map.entries())
      .map(([symbol, ts]) => {
        const s = computeStats(ts);
        return { symbol, asset: ts[0]?.assetClass ?? 'stocks', trades: s.totalTrades, winRate: s.winRate, pf: s.profitFactor, netPnl: Math.round(s.netPnl) };
      })
      .sort((a, b) => b.netPnl - a.netPnl);
  }, [filteredTrades]);

  // Mistakes & Tags
  const byMistake = useMemo(() => {
    const map = new Map<string, { count: number; pnl: number; r: number }>();
    for (const t of filteredTrades) {
      for (const m of t.mistakes) {
        const cur = map.get(m) || { count: 0, pnl: 0, r: 0 };
        cur.count++;
        cur.pnl += t.netPnl;
        cur.r += t.rMultiple;
        map.set(m, cur);
      }
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, ...v, pnl: Math.round(v.pnl) }))
      .sort((a, b) => a.pnl - b.pnl);
  }, [filteredTrades]);

  const byTag = useMemo(() => {
    const map = new Map<string, { count: number; pnl: number; wins: number }>();
    for (const t of filteredTrades) {
      for (const tag of t.tags) {
        const cur = map.get(tag) || { count: 0, pnl: 0, wins: 0 };
        cur.count++;
        cur.pnl += t.netPnl;
        if (t.netPnl > 0) cur.wins++;
        map.set(tag, cur);
      }
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, ...v, pnl: Math.round(v.pnl), winRate: v.count ? (v.wins / v.count) * 100 : 0 }))
      .sort((a, b) => b.pnl - a.pnl);
  }, [filteredTrades]);

  // Hold duration buckets
  const byDuration = useMemo(() => {
    const buckets = [
      { label: '<15m', min: 0, max: 15 },
      { label: '15–30m', min: 15, max: 30 },
      { label: '30–60m', min: 30, max: 60 },
      { label: '60m+', min: 60, max: 9999 },
    ];
    return buckets.map((b) => {
      const ts = filteredTrades.filter((t) => {
        const m = getTradeHoldMinutes(t);
        return m >= b.min && m < b.max;
      });
      const s = computeStats(ts);
      return { label: b.label, trades: s.totalTrades, winRate: s.winRate, netPnl: Math.round(s.netPnl) };
    });
  }, [filteredTrades]);

  // MAE/MFE & R Histogram
  const scatterData = useMemo(
    () =>
      filteredTrades.map((t) => ({
        symbol: t.symbol,
        mae: Math.round(t.mae),
        mfe: Math.round(t.mfe),
        pnl: Math.round(t.netPnl),
        absPnl: Math.max(40, Math.abs(t.netPnl)),
      })),
    [filteredTrades]
  );

  const rHistogram = useMemo(() => {
    const bins = [
      { label: '<-1.5R', test: (r: number) => r < -1.5 },
      { label: '-1.5 to -0.5R', test: (r: number) => r >= -1.5 && r < -0.5 },
      { label: '-0.5 to 0.5R', test: (r: number) => r >= -0.5 && r < 0.5 },
      { label: '0.5 to 1.5R', test: (r: number) => r >= 0.5 && r < 1.5 },
      { label: '1.5 to 2.5R', test: (r: number) => r >= 1.5 && r < 2.5 },
      { label: '2.5R+', test: (r: number) => r >= 2.5 },
    ];
    return bins.map((b) => ({
      label: b.label,
      count: filteredTrades.filter((t) => b.test(t.rMultiple)).length,
    }));
  }, [filteredTrades]);

  // What-If comparison
  const whatIfResult = useMemo(() => {
    const kept = filteredTrades.filter((t) => {
      if (skipEarlyFade && t.playbookId === 'pb-vwap-fade' && getTradeHour(t) < 10) return false;
      if (skipFriAfternoon && new Date(t.entryTime).getUTCDay() === 5 && getTradeHour(t) >= 13) return false;
      if (skipRevenge && t.mistakes.some((m) => m.toLowerCase().includes('revenge'))) return false;
      if (skipOversized && t.mistakes.some((m) => m.toLowerCase().includes('oversiz'))) return false;
      return true;
    });
    const baseEq = computeEquitySeries(filteredTrades);
    const simEq = computeEquitySeries(kept);
    const simMap = new Map(simEq.map((x) => [x.date, x.cumulativePnl]));
    let lastSim = 0;
    const merged = baseEq.map((pt) => {
      if (simMap.has(pt.date)) lastSim = simMap.get(pt.date)!;
      return { label: pt.label, actual: pt.cumulativePnl, simulated: lastSim };
    });
    return { kept, simStats: computeStats(kept), merged };
  }, [filteredTrades, skipEarlyFade, skipFriAfternoon, skipRevenge, skipOversized]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-[#e7e5f2]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === t.id
                ? 'bg-[#141026] text-white shadow-xs'
                : 'text-[#646880] hover:bg-[#f6f5fb] hover:text-[#111322]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="zella-card p-5">
              <h3 className="font-display font-bold text-sm mb-3">Equity Curve</h3>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equitySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#646880' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                    <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Equity']} />
                    <Area type="monotone" dataKey="cumulativePnl" stroke="#6d3df5" fill="#6d3df5" fillOpacity={0.18} strokeWidth={2.2} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="zella-card p-5">
              <h3 className="font-display font-bold text-sm mb-3">Drawdown Curve</h3>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equitySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#646880' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                    <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Drawdown']} />
                    <Area type="monotone" dataKey="drawdown" stroke="#dc2626" fill="#dc2626" fillOpacity={0.16} strokeWidth={2} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="zella-card p-5">
            <h3 className="font-display font-bold text-sm mb-3">Detailed Performance Statistics</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              {[
                ['Total Net P&L', formatCurrency(stats.netPnl, hideAmounts, true)],
                ['Gross Profit', formatCurrency(stats.grossProfit, hideAmounts, true)],
                ['Gross Loss', formatCurrency(-stats.grossLoss, hideAmounts)],
                ['Total Fees', formatCurrency(-stats.totalFees, hideAmounts)],
                ['Profit Factor', stats.profitFactor.toFixed(2)],
                ['Win Rate', formatPct(stats.winRate)],
                ['Day Win Rate', formatPct(stats.dayWinRate)],
                ['Avg Win', formatCurrency(stats.avgWin, hideAmounts, true)],
                ['Avg Loss', formatCurrency(-stats.avgLoss, hideAmounts)],
                ['Avg Win / Loss Ratio', `${stats.avgWinLossRatio.toFixed(2)}x`],
                ['Trade Expectancy', formatCurrency(stats.expectancy, hideAmounts, true)],
                ['Avg R-Multiple', `${stats.avgR.toFixed(2)}R`],
                ['Total R Earned', `${stats.totalR.toFixed(2)}R`],
                ['Max Drawdown (₹)', formatCurrency(-stats.maxDrawdown, hideAmounts)],
                ['Max Drawdown (%)', formatPct(stats.maxDrawdownPct, 2)],
                ['Recovery Factor', stats.recoveryFactor.toFixed(2)],
                ['Sharpe Estimate', stats.sharpeEstimate.toFixed(2)],
                ['Kelly Criterion %', formatPct(Math.max(0, stats.kellyPct))],
                ['Largest Win', formatCurrency(stats.largestWin, hideAmounts, true)],
                ['Largest Loss', formatCurrency(stats.largestLoss, hideAmounts)],
                ['Avg Hold Time', formatDuration(stats.avgHoldMinutes)],
                ['Avg Win Hold', formatDuration(stats.avgWinHoldMinutes)],
                ['Avg Loss Hold', formatDuration(stats.avgLossHoldMinutes)],
                ['Max Win Streak', `${stats.maxConsecutiveWins} trades`],
                ['Max Loss Streak', `${stats.maxConsecutiveLosses} trades`],
              ].map(([k, v]) => (
                <div key={k} className="p-3 rounded-xl bg-[#faf9fe] border border-[#efedf7]">
                  <div className="text-[10px] text-[#646880]">{k}</div>
                  <div className="font-mono font-bold text-[#111322] mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'days-times' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="zella-card p-5">
              <h3 className="font-display font-bold text-sm mb-3">Net P&amp;L by Day of Week</h3>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDow}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#646880' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                    <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Net P&L']} />
                    <Bar dataKey="netPnl" radius={[6, 6, 0, 0]}>
                      {byDow.map((d, i) => (
                        <Cell key={i} fill={d.netPnl >= 0 ? '#16a34a' : '#dc2626'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="zella-card p-5">
              <h3 className="font-display font-bold text-sm mb-3">Net P&amp;L by Entry Hour (ET)</h3>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byHour}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#646880' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                    <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Net P&L']} />
                    <Bar dataKey="netPnl" radius={[6, 6, 0, 0]}>
                      {byHour.map((d, i) => (
                        <Cell key={i} fill={d.netPnl >= 0 ? '#6d3df5' : '#dc2626'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="zella-card p-5">
            <h3 className="font-display font-bold text-sm mb-3">Day × Hour Profit Heatmap</h3>
            <div className="overflow-x-auto">
              <div className="min-w-[600px] space-y-1.5">
                <div className="grid grid-cols-8 gap-1.5 text-[10px] font-semibold text-[#646880] text-center">
                  <div />
                  {[9, 10, 11, 12, 13, 14, 15].map((h) => (
                    <div key={h}>{h}:00 ET</div>
                  ))}
                </div>
                {heatmap.map((row) => (
                  <div key={row.day} className="grid grid-cols-8 gap-1.5 items-center">
                    <div className="text-xs font-semibold text-[#111322] pr-2">{row.day}</div>
                    {row.cells.map((c) => {
                      const bg =
                        c.count === 0
                          ? 'bg-[#faf9fe] text-slate-300 border-[#efedf7]'
                          : c.pnl >= 1500
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : c.pnl >= 0
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : c.pnl <= -1000
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'bg-rose-100 text-rose-800 border-rose-200';
                      return (
                        <div key={c.hour} className={`p-2 rounded-lg border text-center font-mono text-[10px] ${bg}`}>
                          {c.count === 0 ? '—' : formatCurrency(c.pnl, hideAmounts, true)}
                          {c.count > 0 && <div className="text-[9px] opacity-80">{c.count}t</div>}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'instruments' && (
        <div className="zella-card p-5 space-y-4">
          <h3 className="font-display font-bold text-sm">Performance by Symbol</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySymbol}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                <XAxis dataKey="symbol" tick={{ fontSize: 10, fill: '#646880' }} />
                <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Net P&L']} />
                <Bar dataKey="netPnl" radius={[5, 5, 0, 0]}>
                  {bySymbol.map((s, i) => (
                    <Cell key={i} fill={s.netPnl >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[#e7e5f2] text-[10px] uppercase text-[#646880]">
                <tr>
                  <th className="py-2 text-left">Symbol</th>
                  <th className="py-2 text-left">Asset</th>
                  <th className="py-2 text-right">Trades</th>
                  <th className="py-2 text-right">Win %</th>
                  <th className="py-2 text-right">Prof. Factor</th>
                  <th className="py-2 text-right">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eef8]">
                {bySymbol.map((s) => (
                  <tr key={s.symbol}>
                    <td className="py-2 font-mono font-bold">{s.symbol}</td>
                    <td className="py-2 capitalize text-[#646880]">{s.asset}</td>
                    <td className="py-2 text-right font-mono">{s.trades}</td>
                    <td className="py-2 text-right font-mono">{formatPct(s.winRate, 0)}</td>
                    <td className="py-2 text-right font-mono">{s.pf.toFixed(2)}</td>
                    <td className={`py-2 text-right font-mono font-bold ${s.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {formatCurrency(s.netPnl, hideAmounts, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'setups' && (
        <div className="zella-card p-5 space-y-4">
          <h3 className="font-display font-bold text-sm">Playbook Setup Performance</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pbStats.map((p) => ({ name: p.playbook.name.split(' (')[0], netPnl: Math.round(p.stats.netPnl) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#646880' }} />
                <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Net P&L']} />
                <Bar dataKey="netPnl" radius={[6, 6, 0, 0]}>
                  {pbStats.map((p, i) => (
                    <Cell key={i} fill={p.stats.netPnl >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[#e7e5f2] text-[10px] uppercase text-[#646880]">
                <tr>
                  <th className="py-2 text-left">Playbook</th>
                  <th className="py-2 text-right">Trades</th>
                  <th className="py-2 text-right">Win %</th>
                  <th className="py-2 text-right">Prof. Factor</th>
                  <th className="py-2 text-right">Avg R</th>
                  <th className="py-2 text-right">Expectancy</th>
                  <th className="py-2 text-right">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eef8]">
                {pbStats.map((p) => (
                  <tr key={p.playbook.id}>
                    <td className="py-2.5 font-semibold text-[#111322]">{p.playbook.name}</td>
                    <td className="py-2.5 text-right font-mono">{p.stats.totalTrades}</td>
                    <td className="py-2.5 text-right font-mono">{formatPct(p.stats.winRate, 0)}</td>
                    <td className="py-2.5 text-right font-mono">{p.stats.profitFactor.toFixed(2)}</td>
                    <td className="py-2.5 text-right font-mono">{p.stats.avgR.toFixed(2)}R</td>
                    <td className="py-2.5 text-right font-mono">{formatCurrency(p.stats.expectancy, hideAmounts, true)}</td>
                    <td className={`py-2.5 text-right font-mono font-bold ${p.stats.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {formatCurrency(p.stats.netPnl, hideAmounts, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'mistakes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="zella-card p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-rose-700">Cost of Behavioral Mistakes</h3>
            {byMistake.length === 0 ? (
              <div className="text-xs text-[#646880] py-8 text-center">No mistakes logged.</div>
            ) : (
              <div className="space-y-2">
                {byMistake.map((m) => (
                  <div key={m.name} className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-rose-900">{m.name}</div>
                      <div className="text-[10px] text-rose-700/80 font-mono">{m.count} trades · {m.r.toFixed(2)}R</div>
                    </div>
                    <div className="font-mono font-bold text-rose-700">{formatCurrency(m.pnl, hideAmounts, true)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="zella-card p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-[#111322]">Performance by Tag</h3>
            <div className="space-y-2 max-h-[340px] overflow-y-auto">
              {byTag.map((t) => (
                <div key={t.name} className="p-3 rounded-xl bg-[#faf9fe] border border-[#efedf7] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#111322]">{t.name}</div>
                    <div className="text-[10px] text-[#646880] font-mono">{t.count} trades · {formatPct(t.winRate, 0)} WR</div>
                  </div>
                  <div className={`font-mono font-bold ${t.pnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {formatCurrency(t.pnl, hideAmounts, true)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'duration' && (
        <div className="zella-card p-5 space-y-4">
          <h3 className="font-display font-bold text-sm">P&amp;L by Hold Duration</h3>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDuration}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#646880' }} />
                <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Net P&L']} />
                <Bar dataKey="netPnl" radius={[6, 6, 0, 0]}>
                  {byDuration.map((d, i) => (
                    <Cell key={i} fill={d.netPnl >= 0 ? '#277dff' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'risk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="zella-card p-5">
            <h3 className="font-display font-bold text-sm mb-1">MAE vs. MFE Excursion Scatter</h3>
            <p className="text-[11px] text-[#646880] mb-3">Bubble size reflects trade P&amp;L magnitude</p>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" />
                  <XAxis type="number" dataKey="mae" name="MAE (₹)" tick={{ fontSize: 10 }} />
                  <YAxis type="number" dataKey="mfe" name="MFE (₹)" tick={{ fontSize: 10 }} />
                  <ZAxis type="number" dataKey="absPnl" range={[30, 260]} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter data={scatterData}>
                    {scatterData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.pnl >= 0 ? '#16a34a' : '#dc2626'} fillOpacity={0.68} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="zella-card p-5">
            <h3 className="font-display font-bold text-sm mb-1">R-Multiple Distribution</h3>
            <p className="text-[11px] text-[#646880] mb-3">How tightly you cut losers vs. let winners run</p>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rHistogram}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#646880' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#6d3df5" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'what-if' && (
        <div className="space-y-4">
          <div className="zella-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-[#111322]">
                What-If Rule Simulator
              </h3>
              <p className="text-xs text-[#646880]">
                Toggle filters to see your recomputed equity curve if you eliminated specific leaks.
              </p>
            </div>
            <div className="flex items-center gap-4 text-right font-mono">
              <div>
                <div className="text-[10px] text-[#646880]">Actual</div>
                <div className="font-bold text-sm">{formatCurrency(stats.netPnl, hideAmounts, true)}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#6d3df5]">Simulated</div>
                <div className="font-bold text-lg text-emerald-600">{formatCurrency(whatIfResult.simStats.netPnl, hideAmounts, true)}</div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                {formatCurrency(whatIfResult.simStats.netPnl - stats.netPnl, hideAmounts, true)} delta
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['Skip VWAP Fade < 10:00 ET', skipEarlyFade, setSkipEarlyFade],
              ['Skip Friday Afternoon (>1 PM)', skipFriAfternoon, setSkipFriAfternoon],
              ['Eliminate Revenge Trades', skipRevenge, setSkipRevenge],
              ['Eliminate Oversized Losses', skipOversized, setSkipOversized],
            ].map(([label, val, setter]) => (
              <label key={label as string} className="zella-card p-3.5 flex items-center justify-between cursor-pointer text-xs font-semibold">
                <span>{label as string}</span>
                <input
                  type="checkbox"
                  checked={val as boolean}
                  onChange={(e) => (setter as React.Dispatch<React.SetStateAction<boolean>>)(e.target.checked)}
                  className="w-4 h-4 accent-[#6d3df5]"
                />
              </label>
            ))}
          </div>

          <div className="zella-card p-5">
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={whatIfResult.merged}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#646880' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                  <Tooltip formatter={(v: number) => formatCurrency(v, hideAmounts, true)} />
                  <Legend />
                  <Line type="monotone" dataKey="actual" name="Actual P&L" stroke="#94a3b8" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="simulated" name="Simulated (Rules Applied)" stroke="#16a34a" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
