import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Target,
  AlertTriangle,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import {
  computeDailyMap,
  computeStats,
  formatCurrency,
  formatPct,
  getTradeDate,
} from '../utils/analytics';
import { generateSentimentBrief, generateSessionReview } from '../utils/zellaAI';
import { MarkdownLite } from '../components/MarkdownLite';

export const DayViewPage: React.FC = () => {
  const {
    trades,
    selectedDate,
    setSelectedDate,
    journalEntries,
    upsertJournalEntry,
    rules,
    playbooks,
    hideAmounts,
    setSelectedTradeId,
    pushToast,
  } = useJournal();

  const [stage, setStage] = useState<'plan' | 'trade' | 'review'>('review');

  const tradingDates = useMemo(() => computeDailyMap(trades).map((d) => d.date), [trades]);
  const dayTrades = useMemo(
    () =>
      trades
        .filter((t) => getTradeDate(t) === selectedDate)
        .sort((a, b) => a.entryTime.localeCompare(b.entryTime)),
    [trades, selectedDate]
  );

  const dayStats = useMemo(() => computeStats(dayTrades), [dayTrades]);
  const entry = journalEntries[selectedDate] ?? {
    date: selectedDate,
    preMarketBias: 'Neutral' as const,
    preMarketNotes: '',
    keyLevels: '',
    postSessionNotes: '',
    planAdherenceScore: 82,
    mood: 'Balanced' as const,
  };

  const intradayCurve = useMemo(() => {
    let cum = 0;
    return [
      { time: '09:30', pnl: 0 },
      ...dayTrades.map((t) => {
        cum += t.netPnl;
        return { time: t.exitTime.slice(11, 16), pnl: Math.round(cum * 100) / 100 };
      }),
    ];
  }, [dayTrades]);

  const idx = tradingDates.indexOf(selectedDate);
  const goPrev = () => {
    if (idx > 0) setSelectedDate(tradingDates[idx - 1]);
    else if (tradingDates.length > 0 && idx === -1) setSelectedDate(tradingDates[tradingDates.length - 1]);
  };
  const goNext = () => {
    if (idx >= 0 && idx < tradingDates.length - 1) setSelectedDate(tradingDates[idx + 1]);
  };

  const runSentiment = () => {
    const brief = generateSentimentBrief(trades);
    upsertJournalEntry(selectedDate, { aiSentimentBrief: brief });
    pushToast('SA-01 Sentiment Agent updated Pre-Market Brief.');
  };

  const runReview = () => {
    const review = generateSessionReview(selectedDate, trades, rules);
    upsertJournalEntry(selectedDate, {
      aiSessionReview: review,
      tomorrowFocus:
        dayStats.netPnl >= 0
          ? 'Repeat disciplined execution on A+ setups. Keep position size flat after green sessions.'
          : 'Reduce risk to 0.75R on first trade tomorrow and skip any pre-10:00 ET fades.',
    });
    pushToast('SR-03 Session Review Agent scored this day.');
  };

  return (
    <div className="space-y-5">
      {/* Date Navigator Header */}
      <div className="zella-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={goPrev}
            className="p-2 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="font-display font-bold text-base text-[#111322] bg-transparent outline-none cursor-pointer"
            />
            <div className="text-[11px] text-[#646880]">
              {dayTrades.length} trade(s) logged
            </div>
          </div>
          <button
            onClick={goNext}
            disabled={idx === -1 || idx >= tradingDates.length - 1}
            className="p-2 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Stage Daily Workflow Pills */}
        <div className="flex items-center bg-[#f6f5fb] border border-[#e7e5f2] rounded-xl p-1 gap-1">
          {(
            [
              ['plan', '1 · Plan (Start My Day)'],
              ['trade', '2 · Trade (In-Session)'],
              ['review', '3 · Analyze (Session Review)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setStage(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                stage === id
                  ? 'bg-[#141026] text-white shadow-sm'
                  : 'text-[#646880] hover:text-[#111322]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Daily Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'Day Net P&L',
            val: formatCurrency(dayStats.netPnl, hideAmounts, true),
            color: dayStats.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600',
          },
          { label: 'Total Trades', val: String(dayStats.totalTrades), color: 'text-[#111322]' },
          { label: 'Win Rate', val: formatPct(dayStats.winRate, 0), color: 'text-[#111322]' },
          { label: 'Profit Factor', val: dayStats.profitFactor.toFixed(2), color: 'text-[#111322]' },
          { label: 'Gross P&L', val: formatCurrency(dayStats.grossPnl, hideAmounts, true), color: 'text-[#111322]' },
          { label: 'Commissions', val: formatCurrency(-dayStats.totalFees, hideAmounts), color: 'text-rose-600' },
        ].map((item) => (
          <div key={item.label} className="zella-card p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#646880]">
              {item.label}
            </div>
            <div className={`font-mono font-bold text-lg mt-1 ${item.color}`}>{item.val}</div>
          </div>
        ))}
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Active Workflow Stage Card */}
        <div className="xl:col-span-7 space-y-4">
          {stage === 'plan' && (
            <div className="zella-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-base text-[#111322]">
                    Pre-Market Prep · Start My Day
                  </h3>
                  <p className="text-xs text-[#646880]">
                    Set market bias, levels &amp; run Sentiment Agent (`SA-01`)
                  </p>
                </div>
                <button
                  onClick={runSentiment}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Run SA-01 Brief
                </button>
              </div>

              {entry.aiSentimentBrief && (
                <div className="p-4 rounded-xl bg-violet-50 border border-violet-200 text-xs text-[#111322]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6d3df5] mb-1.5 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Market Sentiment Briefing (SA-01)
                  </div>
                  <MarkdownLite content={entry.aiSentimentBrief} />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-[#646880]">
                  Market Bias
                  <select
                    value={entry.preMarketBias}
                    onChange={(e) =>
                      upsertJournalEntry(selectedDate, {
                        preMarketBias: e.target.value as typeof entry.preMarketBias,
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322] bg-white"
                  >
                    <option value="Bullish">Bullish</option>
                    <option value="Bearish">Bearish</option>
                    <option value="Neutral">Neutral</option>
                    <option value="Choppy">Choppy</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#646880]">
                  Key Levels
                  <input
                    value={entry.keyLevels}
                    onChange={(e) => upsertJournalEntry(selectedDate, { keyLevels: e.target.value })}
                    placeholder="SPY 590/595 · ES 5972/5998"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#646880]">
                Pre-Market Game Plan
                <textarea
                  rows={4}
                  value={entry.preMarketNotes}
                  onChange={(e) => upsertJournalEntry(selectedDate, { preMarketNotes: e.target.value })}
                  placeholder="Which A+ setups are you waiting for? What invalidates your thesis?"
                  className="mt-1 w-full p-3 rounded-lg border border-[#e7e5f2] text-xs text-[#111322]"
                />
              </label>
            </div>
          )}

          {stage === 'trade' && (
            <div className="zella-card p-5 space-y-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#111322]">
                  In-Session Guardrails &amp; Mindset Monitor
                </h3>
                <p className="text-xs text-[#646880]">
                  Real-time plan adherence checks against your Progress Tracker rules
                </p>
              </div>

              <div className="space-y-2">
                {rules.map((rule) => {
                  const violated =
                    (rule.metric === 'max_trades_per_day' && dayTrades.length > (rule.threshold ?? 3)) ||
                    (rule.metric === 'no_revenge_trade' && dayTrades.some((t) => t.mistakes.includes('Revenge Trade'))) ||
                    (rule.metric === 'no_setup_before_hour' &&
                      dayTrades.some(
                        (t) =>
                          (!rule.setupFilter || t.playbookId === rule.setupFilter) &&
                          Number(t.entryTime.slice(11, 13)) < (rule.threshold ?? 10)
                      ));
                  return (
                    <div
                      key={rule.id}
                      className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                        violated
                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        {violated ? (
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        )}
                        {rule.title}
                      </div>
                      <span className="font-mono text-[10px] font-bold uppercase">
                        {violated ? 'RULE BROKEN' : 'ON PLAN'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="text-xs font-semibold text-[#646880]">
                  Emotional State
                  <select
                    value={entry.mood}
                    onChange={(e) =>
                      upsertJournalEntry(selectedDate, { mood: e.target.value as typeof entry.mood })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322]"
                  >
                    {['Locked In', 'Balanced', 'Stressed', 'Tilted', 'Tired'].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#646880]">
                  Plan Adherence Score ({entry.planAdherenceScore}%)
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={entry.planAdherenceScore}
                    onChange={(e) =>
                      upsertJournalEntry(selectedDate, { planAdherenceScore: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#6d3df5]"
                  />
                </label>
              </div>
            </div>
          )}

          {stage === 'review' && (
            <div className="zella-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-base text-[#111322]">
                    Post-Session Review (SR-03)
                  </h3>
                  <p className="text-xs text-[#646880]">
                    Compare plan vs. actual execution &amp; feed tomorrow’s focus
                  </p>
                </div>
                <button
                  onClick={runReview}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Run AI Review
                </button>
              </div>

              {entry.aiSessionReview && (
                <div className="p-4 rounded-xl bg-[#141026] text-slate-100 text-xs space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                    Zella Session Review Agent (SR-03)
                  </div>
                  <MarkdownLite content={entry.aiSessionReview} />
                  {entry.tomorrowFocus && (
                    <div className="mt-2 pt-2 border-t border-white/10 text-emerald-300 flex items-start gap-1.5">
                      <Target className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>
                        <strong>Tomorrow’s focus:</strong> {entry.tomorrowFocus}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <label className="block text-xs font-semibold text-[#646880]">
                Session Reflection Notes
                <textarea
                  rows={5}
                  value={entry.postSessionNotes}
                  onChange={(e) => upsertJournalEntry(selectedDate, { postSessionNotes: e.target.value })}
                  placeholder="What went well? Where did you hesitate or drift from your playbook?"
                  className="mt-1 w-full p-3 rounded-lg border border-[#e7e5f2] text-xs text-[#111322]"
                />
              </label>
            </div>
          )}

          {/* Day's Executions Table */}
          <div className="zella-card p-5">
            <h3 className="font-display font-bold text-sm text-[#111322] mb-3">
              Executions on {selectedDate}
            </h3>
            {dayTrades.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#646880]">
                No trades recorded on {selectedDate}. Use the date picker or calendar to pick a trading day.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-[#646880] border-b border-[#e7e5f2]">
                      <th className="py-2 text-left">Time</th>
                      <th className="py-2 text-left">Symbol</th>
                      <th className="py-2 text-left">Setup</th>
                      <th className="py-2 text-right">R</th>
                      <th className="py-2 text-right">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0eef8]">
                    {dayTrades.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedTradeId(t.id)}
                        className="hover:bg-[#faf9fe] cursor-pointer"
                      >
                        <td className="py-2.5 font-mono text-[#646880]">{t.entryTime.slice(11, 16)}</td>
                        <td className="py-2.5 font-mono font-bold text-[#111322]">
                          {t.symbol}{' '}
                          <span className={`text-[9px] px-1.5 py-0.5 rounded ml-1 ${t.side === 'LONG' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                            {t.side}
                          </span>
                        </td>
                        <td className="py-2.5 text-[#646880]">
                          {playbooks.find((p) => p.id === t.playbookId)?.name.split(' (')[0] ?? '—'}
                        </td>
                        <td className={`py-2.5 text-right font-mono font-semibold ${t.rMultiple >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {t.rMultiple >= 0 ? '+' : ''}
                          {t.rMultiple.toFixed(2)}R
                        </td>
                        <td className={`py-2.5 text-right font-mono font-bold ${t.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {formatCurrency(t.netPnl, hideAmounts, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: Intraday Curve */}
        <div className="xl:col-span-5">
          <div className="zella-card p-5 sticky top-[84px]">
            <h3 className="font-display font-bold text-sm text-[#111322] mb-1">
              Intraday Cumulative P&amp;L
            </h3>
            <p className="text-[11px] text-[#646880] mb-3">
              Session equity trajectory from opening bell to close
            </p>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={intradayCurve}>
                  <defs>
                    <linearGradient id="intraGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={dayStats.netPnl >= 0 ? '#16a34a' : '#dc2626'} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={dayStats.netPnl >= 0 ? '#16a34a' : '#dc2626'} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#646880' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#646880' }} tickFormatter={(v) => (hideAmounts ? '••' : `₹${v}`)} />
                  <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Running P&L']} />
                  <Area
                    type="monotone"
                    dataKey="pnl"
                    stroke={dayStats.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                    strokeWidth={2.2}
                    fill="url(#intraGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
