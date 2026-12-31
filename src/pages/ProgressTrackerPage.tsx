import React, { useMemo, useState } from 'react';
import { Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { computeRuleAdherence, formatCurrency, formatPct } from '../utils/analytics';
import { TradingRule } from '../types';

export const ProgressTrackerPage: React.FC = () => {
  const { filteredTrades, rules, addRule, toggleRule, deleteRule, hideAmounts } = useJournal();
  const [title, setTitle] = useState('');
  const [metric, setMetric] = useState<TradingRule['metric']>('max_trades_per_day');
  const [threshold, setThreshold] = useState('3');

  const evaluated = useMemo(() => computeRuleAdherence(filteredTrades, rules), [filteredTrades, rules]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addRule({
      title: title.trim(),
      description: 'Custom trading discipline rule evaluated daily.',
      metric,
      threshold: metric === 'max_trades_per_day' || metric === 'stop_after_consecutive_losses' || metric === 'no_setup_before_hour' ? Number(threshold) || 3 : undefined,
      active: true,
      source: 'user',
    });
    setTitle('');
  };

  return (
    <div className="space-y-5">
      {/* Add rule form */}
      <form onSubmit={handleAdd} className="zella-card p-4 flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[220px] text-xs font-semibold text-[#646880]">
          New Discipline Rule
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Max 2 trades on Fridays"
            className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322]"
          />
        </label>
        <label className="text-xs font-semibold text-[#646880]">
          Evaluation Check
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as TradingRule['metric'])}
            className="mt-1 block px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322] bg-white"
          >
            <option value="max_trades_per_day">Max trades/day</option>
            <option value="stop_after_consecutive_losses">Stop after N losses</option>
            <option value="no_setup_before_hour">No setup before hour (ET)</option>
            <option value="no_revenge_trade">Zero revenge trades</option>
            <option value="manual">Manual check</option>
          </select>
        </label>
        {(metric === 'max_trades_per_day' || metric === 'stop_after_consecutive_losses' || metric === 'no_setup_before_hour') && (
          <label className="w-24 text-xs font-semibold text-[#646880]">
            Threshold
            <input
              type="number"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
            />
          </label>
        )}
        <button type="submit" className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
          <Plus className="w-4 h-4" /> Add Rule
        </button>
      </form>

      {/* Rules Streak Table */}
      <div className="space-y-3">
        {evaluated.map(({ rule, daysEvaluated, followedCount, totalDays, adherencePct, pnlFollowed, pnlBroken }) => (
          <div key={rule.id} className="zella-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={rule.active}
                  onChange={() => toggleRule(rule.id)}
                  className="w-4 h-4 accent-[#6d3df5] cursor-pointer"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold text-sm text-[#111322]">{rule.title}</h3>
                    {rule.source === 'zella-ai' && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-[#6d3df5]">
                        <Sparkles className="w-2.5 h-2.5" /> Zella AI
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#646880]">{rule.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-5 text-xs font-mono">
                <div className="text-right">
                  <div className="text-[10px] text-[#646880] font-sans">Adherence</div>
                  <div className="font-bold text-[#111322]">
                    {formatPct(adherencePct, 0)} <span className="text-[#646880] font-normal">({followedCount}/{totalDays}d)</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-emerald-700 font-sans">Days Followed</div>
                  <div className="font-bold text-emerald-600">{formatCurrency(pnlFollowed, hideAmounts, true)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-rose-700 font-sans">Days Broken</div>
                  <div className="font-bold text-rose-600">{formatCurrency(pnlBroken, hideAmounts, true)}</div>
                </div>
                <button onClick={() => deleteRule(rule.id)} className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Recent 24-day visual streak strip */}
            <div className="flex items-center gap-1 flex-wrap pt-1">
              {daysEvaluated.slice(-24).map((d) => (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.followed ? 'Followed' : `Broken — ${d.reason}`} (${formatCurrency(d.netPnl, hideAmounts, true)})`}
                  className={`w-6 h-6 rounded-md flex items-center justify-center border ${
                    d.followed
                      ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                      : 'bg-rose-100 border-rose-300 text-rose-700'
                  }`}
                >
                  {d.followed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
