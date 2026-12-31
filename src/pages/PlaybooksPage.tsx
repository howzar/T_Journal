import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
} from 'recharts';
import {
  CheckSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { computePlaybookStats, formatCurrency, formatPct } from '../utils/analytics';

export const PlaybooksPage: React.FC = () => {
  const {
    filteredTrades,
    playbooks,
    addPlaybook,
    deletePlaybook,
    updatePlaybook,
    hideAmounts,
    setSelectedTradeId,
  } = useJournal();

  const [selectedPbId, setSelectedPbId] = useState<string>(playbooks[0]?.id ?? '');
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [market, setMarket] = useState('Trending / High RVOL');
  const [timeframe, setTimeframe] = useState('5m');
  const [newRuleText, setNewRuleText] = useState('');

  const pbStats = useMemo(
    () => computePlaybookStats(filteredTrades, playbooks),
    [filteredTrades, playbooks]
  );

  const active = pbStats.find((x) => x.playbook.id === selectedPbId) ?? pbStats[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addPlaybook({
      name: name.trim(),
      description: desc.trim() || 'Custom documented strategy playbook.',
      marketCondition: market,
      timeframe,
      color: '#6d3df5',
      rules: [
        { id: `r-${Date.now()}-1`, text: 'Confirm higher-timeframe trend alignment', category: 'Confirmation' },
        { id: `r-${Date.now()}-2`, text: 'Respect predefined 1R stop loss', category: 'Risk' },
      ],
    });
    setName('');
    setDesc('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#646880]">
          Document your exact strategy rules and measure objective statistical edge per setup.
        </p>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Playbook
        </button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {pbStats.map(({ playbook, stats, curve }) => {
          const isSelected = active?.playbook.id === playbook.id;
          return (
            <button
              key={playbook.id}
              onClick={() => setSelectedPbId(playbook.id)}
              className={`zella-card p-4 text-left transition cursor-pointer ${
                isSelected ? 'ring-2 ring-[#6d3df5] border-[#6d3df5]' : 'hover:border-violet-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: playbook.color }} />
                  <h3 className="font-display font-bold text-sm text-[#111322]">{playbook.name}</h3>
                </div>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f6f5fb] text-[#646880] shrink-0">
                  {stats.totalTrades}t
                </span>
              </div>
              <p className="text-[11px] text-[#646880] mt-1 line-clamp-2">{playbook.description}</p>

              <div className="grid grid-cols-3 gap-2 mt-3 text-[11px]">
                <div>
                  <div className="text-[#646880] text-[10px]">Net P&amp;L</div>
                  <div className={`font-mono font-bold ${stats.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {formatCurrency(stats.netPnl, hideAmounts, true)}
                  </div>
                </div>
                <div>
                  <div className="text-[#646880] text-[10px]">Win %</div>
                  <div className="font-mono font-bold text-[#111322]">{formatPct(stats.winRate, 0)}</div>
                </div>
                <div>
                  <div className="text-[#646880] text-[10px]">Prof. Factor</div>
                  <div className="font-mono font-bold text-[#111322]">{stats.profitFactor.toFixed(2)}</div>
                </div>
              </div>

              <div className="h-[46px] mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={curve.length ? curve : [{ cumulativePnl: 0 }]}>
                    <Area
                      type="monotone"
                      dataKey="cumulativePnl"
                      stroke={stats.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                      fill={stats.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                      fillOpacity={0.14}
                      strokeWidth={1.8}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Playbook Detail */}
      {active && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-5 zella-card p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#111322]">
                  {active.playbook.name} — Rule Checklist
                </h3>
                <p className="text-xs text-[#646880] mt-0.5">
                  {active.playbook.marketCondition} · {active.playbook.timeframe}
                </p>
              </div>
              <button
                onClick={() => deletePlaybook(active.playbook.id)}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {active.playbook.rules.map((r) => (
                <div key={r.id} className="p-2.5 rounded-lg bg-[#faf9fe] border border-[#efedf7] flex items-start justify-between gap-2 text-xs">
                  <div className="flex items-start gap-2">
                    <CheckSquare className="w-4 h-4 text-[#6d3df5] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 mr-1.5">
                        {r.category}
                      </span>
                      {r.text}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      updatePlaybook(active.playbook.id, {
                        rules: active.playbook.rules.filter((x) => x.id !== r.id),
                      })
                    }
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                placeholder="Add new checklist rule…"
                className="flex-1 px-3 py-1.5 rounded-lg border border-[#e7e5f2] text-xs"
              />
              <button
                onClick={() => {
                  if (!newRuleText.trim()) return;
                  updatePlaybook(active.playbook.id, {
                    rules: [
                      ...active.playbook.rules,
                      { id: `r-${Date.now()}`, text: newRuleText.trim(), category: 'Entry' },
                    ],
                  });
                  setNewRuleText('');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#141026] text-white text-xs font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>

          <div className="xl:col-span-7 zella-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-sm text-[#111322]">
                Linked Trades ({active.trades.length})
              </h3>
              <span className="text-xs font-mono text-[#646880]">
                Expectancy: <strong className={active.stats.expectancy >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{formatCurrency(active.stats.expectancy, hideAmounts, true)}/trade</strong> · Avg R: {active.stats.avgR.toFixed(2)}R
              </span>
            </div>
            <div className="max-h-[300px] overflow-y-auto divide-y divide-[#f0eef8]">
              {active.trades.slice(0, 20).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTradeId(t.id)}
                  className="w-full py-2 flex items-center justify-between text-xs hover:bg-[#faf9fe] px-2 rounded cursor-pointer"
                >
                  <div className="flex items-center gap-2 font-mono">
                    <span className="text-[#646880]">{t.entryTime.slice(0, 10)}</span>
                    <span className="font-bold text-[#111322]">{t.symbol}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${t.side === 'LONG' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{t.side}</span>
                  </div>
                  <div className="font-mono font-bold">
                    <span className={t.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {formatCurrency(t.netPnl, hideAmounts, true)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Playbook Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-[#0b0a18]/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 border border-[#e7e5f2] shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Create Playbook</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="w-5 h-5 text-[#646880]" /></button>
            </div>
            <label className="block text-xs font-semibold text-[#646880]">
              Strategy Name
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ICT Fair Value Gap" className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm" />
            </label>
            <label className="block text-xs font-semibold text-[#646880]">
              Description
              <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#646880]">
                Market Condition
                <input value={market} onChange={(e) => setMarket(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs" />
              </label>
              <label className="text-xs font-semibold text-[#646880]">
                Timeframe
                <input value={timeframe} onChange={(e) => setTimeframe(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-[#e7e5f2] text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer">Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
