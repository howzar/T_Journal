import React, { useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { computeDailyMap, computeStats, formatCurrency, formatPct } from '../utils/analytics';

export const SpacesPropsPage: React.FC = () => {
  const { accounts, trades, stats, hideAmounts, syncBroker, addAccount, pushToast } = useJournal();
  const [showAdd, setShowAdd] = useState(false);
  const [accName, setAccName] = useState('');
  const [broker, setBroker] = useState('TopStepX');
  const [type, setType] = useState<'Live' | 'Prop Evaluation' | 'Funded Prop' | 'Paper'>('Prop Evaluation');
  const [balance, setBalance] = useState('50000');
  const [copiedMentor, setCopiedMentor] = useState(false);

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const bal = Number(balance) || 50000;
    addAccount({
      name: accName.trim(),
      broker,
      type,
      currency: 'USD',
      startingBalance: bal,
      color: type === 'Live' ? '#6d3df5' : '#277dff',
      propRules:
        type === 'Prop Evaluation' || type === 'Funded Prop'
          ? {
              firm: broker,
              profitTarget: Math.round(bal * 0.06),
              maxDailyLoss: Math.round(bal * 0.02),
              maxTrailingDrawdown: Math.round(bal * 0.04),
              minTradingDays: 5,
              consistencyCapPct: 50,
            }
          : undefined,
    });
    setAccName('');
    setShowAdd(false);
  };

  const copyMentorReport = async () => {
    const summary = `ZellaJournal Mentor Snapshot\nZella Score: ${stats.zellaScore.toFixed(2)}\nTrades: ${stats.totalTrades} | Win Rate: ${formatPct(stats.winRate)} | Profit Factor: ${stats.profitFactor.toFixed(2)}\nAvg R: ${stats.avgR.toFixed(2)}R | Day Win %: ${formatPct(stats.dayWinRate)}\nMax Drawdown: ${formatPct(stats.maxDrawdownPct, 2)}\n${hideAmounts ? '(Dollar amounts masked)' : `Net P&L: ${formatCurrency(stats.netPnl, false, true)}`}`;
    await navigator.clipboard.writeText(summary);
    setCopiedMentor(true);
    pushToast('Copied shareable Mentor Mode snapshot!');
    setTimeout(() => setCopiedMentor(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Prop Firm & Accounts */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-base text-[#111322] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#6d3df5]" /> Connected Accounts &amp; Prop Firm Guardrails
          </h2>
          <p className="text-xs text-[#646880]">
            Track profit targets, trailing max drawdown, and daily loss proximity across every account.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Connect Account
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {accounts.map((acc) => {
          const accTrades = trades.filter((t) => t.accountId === acc.id);
          const accStats = computeStats(accTrades, acc.startingBalance);
          const daily = computeDailyMap(accTrades);
          const worstDay = daily.length ? Math.min(...daily.map((d) => d.netPnl)) : 0;
          const profitPct = acc.propRules
            ? Math.max(0, Math.min(100, (accStats.netPnl / acc.propRules.profitTarget) * 100))
            : 0;
          const ddPct = acc.propRules
            ? Math.max(0, Math.min(100, (accStats.maxDrawdown / acc.propRules.maxTrailingDrawdown) * 100))
            : 0;

          return (
            <div key={acc.id} className="zella-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: acc.color }} />
                    <h3 className="font-display font-bold text-sm text-[#111322]">{acc.name}</h3>
                  </div>
                  <div className="text-[11px] text-[#646880] mt-0.5">
                    {acc.broker} · {acc.type}
                  </div>
                </div>
                <button
                  onClick={() => syncBroker(acc.id)}
                  className="p-1.5 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer"
                  title="Sync account"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#6d3df5]" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-[#faf9fe] border border-[#efedf7]">
                  <div className="text-[10px] text-[#646880]">Balance</div>
                  <div className="font-mono font-bold text-[#111322]">
                    {formatCurrency(acc.currentBalance, hideAmounts)}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#faf9fe] border border-[#efedf7]">
                  <div className="text-[10px] text-[#646880]">Net P&amp;L</div>
                  <div className={`font-mono font-bold ${accStats.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {formatCurrency(accStats.netPnl, hideAmounts, true)}
                  </div>
                </div>
              </div>

              {acc.propRules ? (
                <div className="space-y-2.5 text-[11px]">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[#646880] font-medium">Profit Target</span>
                      <span className="font-mono font-semibold">{formatCurrency(accStats.netPnl, hideAmounts, true)} / {formatCurrency(acc.propRules.profitTarget, hideAmounts)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-emerald-100 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${profitPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[#646880] font-medium">Trailing Drawdown Used</span>
                      <span className="font-mono font-semibold text-rose-600">{formatCurrency(accStats.maxDrawdown, hideAmounts)} / {formatCurrency(acc.propRules.maxTrailingDrawdown, hideAmounts)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-rose-100 overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${ddPct}%` }} />
                    </div>
                  </div>
                  <div className="flex justify-between text-[#646880] font-mono pt-1 border-t border-[#f0eef8]">
                    <span>Worst Day: {formatCurrency(worstDay, hideAmounts, true)}</span>
                    <span>Days: {accStats.tradingDays}/{acc.propRules.minTradingDays}</span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[#646880] font-mono flex justify-between pt-2 border-t border-[#f0eef8]">
                  <span>WR: {formatPct(accStats.winRate, 0)}</span>
                  <span>PF: {accStats.profitFactor.toFixed(2)}</span>
                  <span>Score: {accStats.zellaScore.toFixed(1)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mentor Mode & Spaces */}
      <div className="zella-card p-6 bg-[#141026] text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
            <Users className="w-3.5 h-3.5 text-pink-400" /> Spaces &amp; Mentor Mode
          </div>
          <h3 className="font-display font-bold text-lg">Share your journal with a mentor or trading group</h3>
          <p className="text-xs text-slate-300 max-w-xl">
            Toggle the topbar eye icon anytime to hide dollar amounts while keeping your Win %, R-Multiples, Profit Factor, and Zella Score visible for coaching reviews.
          </p>
        </div>
        <button
          onClick={copyMentorReport}
          className="shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-xl zella-gradient text-white text-xs font-semibold cursor-pointer"
        >
          {copiedMentor ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copiedMentor ? 'Copied Snapshot!' : 'Copy Mentor Snapshot'}
        </button>
      </div>

      {/* Connect Account Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-[#0b0a18]/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateAccount} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 border border-[#e7e5f2] shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Connect Trading Account</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer"><X className="w-5 h-5 text-[#646880]" /></button>
            </div>
            <label className="block text-xs font-semibold text-[#646880]">
              Account Name
              <input required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="e.g. Apex 50K #2" className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#646880]">
                Broker / Firm
                <input value={broker} onChange={(e) => setBroker(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs" />
              </label>
              <label className="text-xs font-semibold text-[#646880]">
                Account Type
                <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs bg-white">
                  <option value="Live">Live</option>
                  <option value="Prop Evaluation">Prop Evaluation</option>
                  <option value="Funded Prop">Funded Prop</option>
                  <option value="Paper">Paper</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-[#646880]">
              Starting Balance ($)
              <input type="number" value={balance} onChange={(e) => setBalance(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-[#e7e5f2] text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer">Connect</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
