import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Search,
  Sparkles,
  Tag,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import {
  exportTradesToCSV,
  formatCurrencyExact,
  formatDuration,
  getTradeHoldMinutes,
  getTradeStatus,
} from '../utils/analytics';

type SortKey = 'entryTime' | 'netPnl' | 'rMultiple' | 'symbol';

export const TradesPage: React.FC = () => {
  const {
    filteredTrades,
    playbooks,
    accounts,
    hideAmounts,
    setSelectedTradeId,
    tagTradesBulk,
    assignPlaybookBulk,
    runAgentNow,
    agents,
    pushToast,
  } = useJournal();

  const [query, setQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WIN' | 'LOSS' | 'BE'>('ALL');
  const [assetFilter, setAssetFilter] = useState('ALL');
  const [playbookFilter, setPlaybookFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('entryTime');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTag, setBulkTag] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = filteredTrades.filter((t) => {
      if (sideFilter !== 'ALL' && t.side !== sideFilter) return false;
      if (statusFilter !== 'ALL' && getTradeStatus(t) !== statusFilter) return false;
      if (assetFilter !== 'ALL' && t.assetClass !== assetFilter) return false;
      if (playbookFilter !== 'ALL' && (t.playbookId ?? '') !== playbookFilter) return false;
      if (q) {
        const hay = `${t.symbol} ${t.tags.join(' ')} ${t.mistakes.join(' ')} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'entryTime') cmp = a.entryTime.localeCompare(b.entryTime);
      else if (sortKey === 'netPnl') cmp = a.netPnl - b.netPnl;
      else if (sortKey === 'rMultiple') cmp = a.rMultiple - b.rMultiple;
      else cmp = a.symbol.localeCompare(b.symbol);
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [filteredTrades, query, sideFilter, statusFilter, assetFilter, playbookFilter, sortKey, sortAsc]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortAsc(!sortAsc);
    else {
      setSortKey(k);
      setSortAsc(false);
    }
  };

  const toggleAll = () => {
    if (selectedIds.size === rows.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(rows.map((r) => r.id)));
  };

  const handleExport = () => {
    const csv = exportTradesToCSV(rows, playbooks);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zellajournal-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Exported ${rows.length} trades to CSV.`);
  };

  const autoTagger = agents.find((a) => a.role === 'Auto-Tagger');

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="zella-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#646880] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol, tag, mistake, note…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#e7e5f2] bg-[#faf9fe] text-xs outline-none focus:border-[#6d3df5]"
            />
          </div>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs bg-white">
            <option value="ALL">All Outcomes</option>
            <option value="WIN">Winners</option>
            <option value="LOSS">Losers</option>
            <option value="BE">Breakeven</option>
          </select>

          <select value={sideFilter} onChange={(e) => setSideFilter(e.target.value as typeof sideFilter)} className="px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs bg-white">
            <option value="ALL">All Sides</option>
            <option value="LONG">Long</option>
            <option value="SHORT">Short</option>
          </select>

          <select value={assetFilter} onChange={(e) => setAssetFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs bg-white">
            <option value="ALL">All Assets</option>
            <option value="stocks">Stocks</option>
            <option value="options">Options</option>
            <option value="futures">Futures</option>
            <option value="forex">Forex</option>
          </select>

          <select value={playbookFilter} onChange={(e) => setPlaybookFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs bg-white">
            <option value="ALL">All Playbooks</option>
            {playbooks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {autoTagger && (
            <button
              onClick={() => runAgentNow(autoTagger.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200 text-[#6d3df5] text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto-Tag (AT-02)
            </button>
          )}
          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e7e5f2] bg-white hover:bg-[#f6f5fb] text-xs font-semibold text-[#111322] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Bulk actions bar */}
      {selectedIds.size > 0 && (
        <div className="rounded-xl bg-[#141026] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold">{selectedIds.size} trades selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder="Tag name…"
              className="px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-400 outline-none"
            />
            <button
              onClick={() => {
                if (!bulkTag.trim()) return;
                tagTradesBulk(Array.from(selectedIds), bulkTag.trim());
                pushToast(`Tagged ${selectedIds.size} trades as "${bulkTag.trim()}"`);
                setBulkTag('');
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-violet-600 hover:bg-violet-500 font-semibold cursor-pointer"
            >
              <Tag className="w-3 h-3" /> Apply Tag
            </button>
            <select
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                assignPlaybookBulk(Array.from(selectedIds), e.target.value === 'NONE' ? null : e.target.value);
                e.target.value = '';
              }}
              className="px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-xs text-white outline-none"
            >
              <option value="" className="text-black">Assign playbook…</option>
              {playbooks.map((p) => (
                <option key={p.id} value={p.id} className="text-black">{p.name}</option>
              ))}
              <option value="NONE" className="text-black">Clear playbook</option>
            </select>
            <button onClick={() => setSelectedIds(new Set())} className="text-slate-300 hover:text-white underline ml-1 cursor-pointer">
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="zella-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#faf9fe] border-b border-[#e7e5f2] text-[10px] uppercase tracking-wide text-[#646880]">
              <tr>
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && selectedIds.size === rows.length}
                    onChange={toggleAll}
                    className="accent-[#6d3df5] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-2 text-left cursor-pointer hover:text-[#111322]" onClick={() => toggleSort('entryTime')}>
                  <span className="inline-flex items-center gap-1">Date / Time <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-2 text-left cursor-pointer hover:text-[#111322]" onClick={() => toggleSort('symbol')}>
                  <span className="inline-flex items-center gap-1">Symbol <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-2 text-left">Account</th>
                <th className="py-3 px-2 text-left">Side</th>
                <th className="py-3 px-2 text-left">Playbook</th>
                <th className="py-3 px-2 text-right">Hold</th>
                <th className="py-3 px-2 text-right cursor-pointer hover:text-[#111322]" onClick={() => toggleSort('rMultiple')}>
                  <span className="inline-flex items-center gap-1">R-Mult <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-2 text-right cursor-pointer hover:text-[#111322]" onClick={() => toggleSort('netPnl')}>
                  <span className="inline-flex items-center gap-1">Net P&amp;L <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-3 text-left">Tags &amp; Mistakes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0eef8]">
              {rows.map((t) => {
                const pb = playbooks.find((p) => p.id === t.playbookId);
                const acc = accounts.find((a) => a.id === t.accountId);
                return (
                  <tr
                    key={t.id}
                    className="hover:bg-[#faf9fe] transition"
                  >
                    <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(t.id)}
                        onChange={() => {
                          const next = new Set(selectedIds);
                          if (next.has(t.id)) next.delete(t.id);
                          else next.add(t.id);
                          setSelectedIds(next);
                        }}
                        className="accent-[#6d3df5] cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[#646880] whitespace-nowrap cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      {t.entryTime.slice(0, 10)} <span className="text-slate-400">{t.entryTime.slice(11, 16)}</span>
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold text-[#111322] cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      {t.symbol}
                    </td>
                    <td className="py-2.5 px-2 text-[#646880] whitespace-nowrap cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: acc?.color ?? '#6d3df5' }} />
                      {acc?.broker ?? 'Account'}
                    </td>
                    <td className="py-2.5 px-2 cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${t.side === 'LONG' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {t.side}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-[#111322] whitespace-nowrap cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      {pb ? pb.name.split(' (')[0] : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#646880] cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      {formatDuration(getTradeHoldMinutes(t))}
                    </td>
                    <td className={`py-2.5 px-2 text-right font-mono font-semibold cursor-pointer ${t.rMultiple >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} onClick={() => setSelectedTradeId(t.id)}>
                      {t.rMultiple >= 0 ? '+' : ''}
                      {t.rMultiple.toFixed(2)}R
                    </td>
                    <td className={`py-2.5 px-2 text-right font-mono font-bold whitespace-nowrap cursor-pointer ${t.netPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} onClick={() => setSelectedTradeId(t.id)}>
                      {formatCurrencyExact(t.netPnl, hideAmounts, true)}
                    </td>
                    <td className="py-2.5 px-3 cursor-pointer" onClick={() => setSelectedTradeId(t.id)}>
                      <div className="flex flex-wrap gap-1">
                        {t.mistakes.slice(0, 1).map((m) => (
                          <span key={m} className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-medium">
                            {m}
                          </span>
                        ))}
                        {t.tags.slice(0, 2).map((tag) => (
                          <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-50 text-violet-700 font-medium">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <div className="py-12 text-center text-xs text-[#646880]">
              No trades match your active filters.
            </div>
          )}
        </div>
        <div className="px-4 py-2.5 border-t border-[#e7e5f2] bg-[#faf9fe] text-[11px] text-[#646880] flex justify-between">
          <span>Showing {rows.length} of {filteredTrades.length} trades</span>
          <span>Click any row to open execution chart &amp; AI review drawer</span>
        </div>
      </div>
    </div>
  );
};
