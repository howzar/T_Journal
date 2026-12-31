import React, { useMemo, useState } from 'react';
import {
  PlayCircle,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import {
  formatCurrencyExact,
  formatDuration,
  getTradeHoldMinutes,
  getTradeStatus,
} from '../utils/analytics';
import { Trade } from '../types';

function buildSimulatedPricePath(trade: Trade) {
  const pts: number[] = [];
  const steps = 28;
  const seedBase = trade.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  let r = seedBase;
  const rand = () => {
    r = (r * 9301 + 49297) % 233280;
    return r / 233280;
  };
  const start = trade.entryPrice;
  const end = trade.exitPrice;
  const range = Math.max(Math.abs(end - start), Math.abs(trade.entryPrice - trade.stopLoss), start * 0.004);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const linear = start + (end - start) * t;
    const wobble =
      i === 0 || i === steps ? 0 : (rand() - 0.5) * range * 0.65 * Math.sin(t * Math.PI);
    pts.push(linear + wobble);
  }
  return pts;
}

export const TradeDetailDrawer: React.FC = () => {
  const {
    trades,
    selectedTradeId,
    setSelectedTradeId,
    playbooks,
    accounts,
    updateTrade,
    deleteTrade,
    hideAmounts,
    setRoute,
    pushToast,
  } = useJournal();

  const [newTag, setNewTag] = useState('');
  const [newMistake, setNewMistake] = useState('');

  const trade = useMemo(
    () => trades.find((t) => t.id === selectedTradeId) ?? null,
    [trades, selectedTradeId]
  );

  const path = useMemo(() => (trade ? buildSimulatedPricePath(trade) : []), [trade]);

  if (!trade) return null;

  const status = getTradeStatus(trade);
  const acc = accounts.find((a) => a.id === trade.accountId);
  const holdMin = getTradeHoldMinutes(trade);

  // SVG chart scaling
  const minP = Math.min(...path, trade.stopLoss, trade.entryPrice, trade.exitPrice);
  const maxP = Math.max(...path, trade.takeProfit, trade.entryPrice, trade.exitPrice);
  const pad = Math.max((maxP - minP) * 0.14, 0.01);
  const lo = minP - pad;
  const hi = maxP + pad;
  const W = 440;
  const H = 160;
  const yOf = (p: number) => H - ((p - lo) / (hi - lo)) * (H - 20) - 10;
  const xOf = (i: number) => 20 + (i / (path.length - 1)) * (W - 40);
  const polyline = path.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p).toFixed(1)}`).join(' ');

  const generateAiTradeNote = () => {
    const pbName = playbooks.find((p) => p.id === trade.playbookId)?.name ?? 'discretionary setup';
    const note =
      trade.netPnl >= 0
        ? `AI Review: Solid ${trade.side} execution on ${trade.symbol} (${pbName}). Captured ${trade.rMultiple.toFixed(2)}R in ${formatDuration(holdMin)} with MAE contained at ${formatCurrencyExact(trade.mae, hideAmounts)} vs MFE ${formatCurrencyExact(trade.mfe, hideAmounts)}. ${trade.mfe > trade.grossPnl * 1.4 ? 'Potential upside left on the table — consider trailing a partial runner along 9 EMA.' : 'Strong exit efficiency near peak favorable excursion.'}`
        : `AI Review: ${trade.symbol} ${trade.side} closed at ${trade.rMultiple.toFixed(2)}R. Max drawdown hit ${formatCurrencyExact(trade.mae, hideAmounts)}. ${trade.mistakes.length ? `Flagged mistake(s): ${trade.mistakes.join(', ')}.` : 'Confirm 5m structure close before entry next time.'}`;
    updateTrade(trade.id, { notes: note });
    pushToast('Zella AI drafted post-trade analysis note.');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0b0a18]/45 backdrop-blur-[1px]">
      <div className="flex-1" onClick={() => setSelectedTradeId(null)} />
      <aside className="w-full max-w-[520px] bg-white h-full shadow-2xl border-l border-[#e7e5f2] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#e7e5f2] flex items-center justify-between bg-[#faf9fe]">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-xl text-[#111322] font-mono">
                {trade.symbol}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  trade.side === 'LONG'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {trade.side}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  status === 'WIN'
                    ? 'bg-emerald-600 text-white'
                    : status === 'LOSS'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {status}
              </span>
            </div>
            <div className="text-xs text-[#646880] mt-0.5">
              {acc?.name} · {trade.entryTime.slice(0, 10)} · {trade.entryTime.slice(11, 16)} →{' '}
              {trade.exitTime.slice(11, 16)} ET ({formatDuration(holdMin)})
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setRoute('replay');
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#141026] text-white text-xs font-semibold hover:bg-[#2c2350] cursor-pointer"
              title="Open in Trade Replay"
            >
              <PlayCircle className="w-3.5 h-3.5 text-pink-400" />
              Replay
            </button>
            <button
              onClick={() => setSelectedTradeId(null)}
              className="p-1.5 rounded-lg hover:bg-slate-200/60 text-[#646880] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* P&L Banner */}
          <div
            className={`p-4 rounded-xl border flex items-center justify-between ${
              trade.netPnl >= 0
                ? 'bg-[#e8f8ef] border-emerald-200'
                : 'bg-[#fdecec] border-rose-200'
            }`}
          >
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#646880]">
                Net P&amp;L
              </div>
              <div
                className={`font-display font-bold text-2xl font-mono font-tabular ${
                  trade.netPnl >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrencyExact(trade.netPnl, hideAmounts, true)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#646880]">
                Realized R
              </div>
              <div
                className={`font-mono font-bold text-xl ${
                  trade.rMultiple >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {trade.rMultiple >= 0 ? '+' : ''}
                {trade.rMultiple.toFixed(2)}R
              </div>
            </div>
          </div>

          {/* Execution path chart */}
          <div className="rounded-xl border border-[#e7e5f2] bg-[#faf9fe] p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#646880] mb-1">
              <span>Execution Chart (Simulated Tick Path)</span>
              <span className="font-mono">
                E: {trade.entryPrice.toFixed(2)} · X: {trade.exitPrice.toFixed(2)}
              </span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[160px]">
              {/* Stop loss line */}
              <line
                x1="15"
                x2={W - 15}
                y1={yOf(trade.stopLoss)}
                y2={yOf(trade.stopLoss)}
                stroke="#ef4444"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              {/* Take profit line */}
              <line
                x1="15"
                x2={W - 15}
                y1={yOf(trade.takeProfit)}
                y2={yOf(trade.takeProfit)}
                stroke="#16a34a"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <polyline
                fill="none"
                stroke={trade.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                strokeWidth="2.2"
                points={polyline}
              />
              <circle cx={xOf(0)} cy={yOf(trade.entryPrice)} r="5" fill="#6d3df5" stroke="#fff" strokeWidth="1.5" />
              <circle
                cx={xOf(path.length - 1)}
                cy={yOf(trade.exitPrice)}
                r="5"
                fill={trade.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                stroke="#fff"
                strokeWidth="1.5"
              />
              <text x="16" y={Math.max(12, yOf(trade.takeProfit) - 4)} fill="#15803d" fontSize="9" fontFamily="JetBrains Mono">
                TP {trade.takeProfit.toFixed(2)}
              </text>
              <text x="16" y={Math.min(H - 4, yOf(trade.stopLoss) + 10)} fill="#b91c1c" fontSize="9" fontFamily="JetBrains Mono">
                SL {trade.stopLoss.toFixed(2)}
              </text>
            </svg>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            {[
              ['Quantity', `${trade.qty}`],
              ['Gross P&L', formatCurrencyExact(trade.grossPnl, hideAmounts, true)],
              ['Commissions', formatCurrencyExact(-trade.fees, hideAmounts)],
              ['Planned Risk', formatCurrencyExact(trade.riskAmount, hideAmounts)],
              ['MAE (Drawdown)', formatCurrencyExact(trade.mae, hideAmounts)],
              ['MFE (Peak Gain)', formatCurrencyExact(trade.mfe, hideAmounts)],
            ].map(([label, val]) => (
              <div key={label} className="p-2.5 rounded-lg border border-[#e7e5f2] bg-white">
                <div className="text-[10px] text-[#646880]">{label}</div>
                <div className="font-mono font-semibold text-[#111322] mt-0.5">{val}</div>
              </div>
            ))}
          </div>

          {/* Playbook & Emotion */}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-[#646880]">
              Playbook Setup
              <select
                value={trade.playbookId ?? ''}
                onChange={(e) => updateTrade(trade.id, { playbookId: e.target.value || null })}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322] bg-white"
              >
                <option value="">Unassigned</option>
                {playbooks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#646880]">
              Mindset / Emotion
              <select
                value={trade.emotion}
                onChange={(e) => updateTrade(trade.id, { emotion: e.target.value as Trade['emotion'] })}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322] bg-white"
              >
                {['Calm', 'Focused', 'Confident', 'FOMO', 'Frustrated', 'Hesitant', 'Overconfident'].map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Star rating */}
          <div className="flex items-center justify-between py-2 border-y border-[#efedf7]">
            <span className="text-xs font-semibold text-[#646880]">Execution Rating</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => updateTrade(trade.id, { rating: n as Trade['rating'] })}
                  className="cursor-pointer"
                >
                  <Star
                    className={`w-4 h-4 ${
                      n <= trade.rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Tags */}
          <div>
            <div className="text-xs font-semibold text-[#646880] mb-1.5">Tags</div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {trade.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[11px] font-medium"
                >
                  {tag}
                  <button
                    onClick={() =>
                      updateTrade(trade.id, { tags: trade.tags.filter((t) => t !== tag) })
                    }
                    className="hover:text-violet-950 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-1.5">
              <input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTag.trim()) {
                    e.preventDefault();
                    updateTrade(trade.id, {
                      tags: Array.from(new Set([...trade.tags, newTag.trim()])),
                    });
                    setNewTag('');
                  }
                }}
                placeholder="Add tag + Enter"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs"
              />
            </div>
          </div>

          {/* Mistakes */}
          <div>
            <div className="text-xs font-semibold text-[#646880] mb-1.5">Mistakes</div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {trade.mistakes.map((m) => (
                <span
                  key={m}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-medium"
                >
                  {m}
                  <button
                    onClick={() =>
                      updateTrade(trade.id, {
                        mistakes: trade.mistakes.filter((x) => x !== m),
                      })
                    }
                    className="hover:text-rose-950 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <input
              value={newMistake}
              onChange={(e) => setNewMistake(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newMistake.trim()) {
                  e.preventDefault();
                  updateTrade(trade.id, {
                    mistakes: Array.from(new Set([...trade.mistakes, newMistake.trim()])),
                  });
                  setNewMistake('');
                }
              }}
              placeholder="Flag mistake + Enter (e.g. Chased Entry)"
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs"
            />
          </div>

          {/* Notes + AI writer */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-[#646880]">Post-Trade Notes</span>
              <button
                onClick={generateAiTradeNote}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-violet-50 hover:bg-violet-100 text-[#6d3df5] text-[11px] font-semibold cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Write notes with AI
              </button>
            </div>
            <textarea
              rows={4}
              value={trade.notes}
              onChange={(e) => updateTrade(trade.id, { notes: e.target.value })}
              className="w-full p-3 rounded-lg border border-[#e7e5f2] text-xs text-[#111322] leading-relaxed"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#e7e5f2] bg-[#faf9fe] flex items-center justify-between">
          <button
            onClick={() => deleteTrade(trade.id)}
            className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Trade
          </button>
          <button
            onClick={() => setSelectedTradeId(null)}
            className="px-4 py-1.5 rounded-lg bg-[#141026] text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
};
