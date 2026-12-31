import React, { useState } from 'react';
import { Check, RefreshCw, Upload, X, Zap } from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { AssetClass, Trade, TradeSide } from '../types';
import { parseCSVTrades } from '../utils/analytics';
import { convertDhanLegsToTrades, fetchDhanTrades, loadDhanConfig } from '../utils/dhan';

const SAMPLE_CSV = `symbol,side,qty,entryPrice,exitPrice,fees,entryTime,exitTime,notes
NVDA,LONG,100,141.50,146.20,3.20,2026-12-30T10:15:00Z,2026-12-30T11:02:00Z,Clean ORB-15 breakout
AAPL,SHORT,150,234.80,236.10,3.50,2026-12-30T09:42:00Z,2026-12-30T09:58:00Z,Early fade into strong open
ES,LONG,1,5982.00,5991.50,4.20,2026-12-30T13:20:00Z,2026-12-30T14:05:00Z,VWAP reclaim runner`;

export const AddTradeModal: React.FC = () => {
  const {
    showAddTradeModal,
    setShowAddTradeModal,
    accounts,
    playbooks,
    addTrade,
    addTradesBulk,
    syncBroker,
    setRoute,
    pushToast,
  } = useJournal();

  const [tab, setTab] = useState<'manual' | 'csv' | 'sync' | 'dhan'>('manual');
  const [dhanBusy, setDhanBusy] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'acc-main');
  const [symbol, setSymbol] = useState('NVDA');
  const [assetClass, setAssetClass] = useState<AssetClass>('stocks');
  const [side, setSide] = useState<TradeSide>('LONG');
  const [qty, setQty] = useState('100');
  const [entryPrice, setEntryPrice] = useState('142.50');
  const [exitPrice, setExitPrice] = useState('146.80');
  const [stopLoss, setStopLoss] = useState('140.50');
  const [takeProfit, setTakeProfit] = useState('148.50');
  const [fees, setFees] = useState('3.20');
  const [entryTime, setEntryTime] = useState('2026-12-30T10:10');
  const [exitTime, setExitTime] = useState('2026-12-30T10:52');
  const [playbookId, setPlaybookId] = useState(playbooks[0]?.id ?? '');
  const [tags, setTags] = useState('Morning Session, A+ Setup');
  const [mistakes, setMistakes] = useState('');
  const [emotion, setEmotion] = useState<Trade['emotion']>('Focused');
  const [rating, setRating] = useState<Trade['rating']>(4);
  const [notes, setNotes] = useState('');

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const previewTrades = csvText.trim() ? parseCSVTrades(csvText, accountId) : [];

  if (!showAddTradeModal) return null;

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Number(qty) || 1;
    const ep = Number(entryPrice) || 100;
    const xp = Number(exitPrice) || ep;
    const sl = Number(stopLoss) || (side === 'LONG' ? ep * 0.99 : ep * 1.01);
    const tp = Number(takeProfit) || (side === 'LONG' ? ep * 1.02 : ep * 0.98);
    const f = Number(fees) || 0;
    const mult =
      assetClass === 'options' ? 100 : assetClass === 'futures' ? (symbol.startsWith('M') ? 5 : 50) : assetClass === 'forex' ? 100000 : 1;
    const grossPnl = Math.round((side === 'LONG' ? xp - ep : ep - xp) * q * mult * 100) / 100;
    const netPnl = Math.round((grossPnl - f) * 100) / 100;
    const riskAmount = Math.max(50, Math.round(Math.abs(ep - sl) * q * mult * 100) / 100);

    addTrade({
      id: `tr-${Date.now()}`,
      accountId,
      symbol: symbol.trim().toUpperCase(),
      assetClass,
      side,
      qty: q,
      entryPrice: ep,
      exitPrice: xp,
      stopLoss: sl,
      takeProfit: tp,
      entryTime: new Date(entryTime + ':00Z').toISOString(),
      exitTime: new Date(exitTime + ':00Z').toISOString(),
      fees: f,
      grossPnl,
      netPnl,
      riskAmount,
      rMultiple: Math.round((netPnl / riskAmount) * 100) / 100,
      mae: Math.round(riskAmount * (netPnl >= 0 ? 0.25 : 1.1)),
      mfe: Math.round(netPnl >= 0 ? Math.abs(grossPnl) * 1.2 : riskAmount * 0.35),
      playbookId: playbookId || null,
      tags: tags.split(',').map((s) => s.trim()).filter(Boolean),
      mistakes: mistakes.split(',').map((s) => s.trim()).filter(Boolean),
      emotion,
      rating,
      notes,
      multiplier: mult,
    });
    setShowAddTradeModal(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0b0a18]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl border border-[#e7e5f2] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e7e5f2] flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg text-[#111322]">Add Trades</h2>
            <p className="text-xs text-[#646880]">Manual log, CSV import, or real-time broker auto-sync</p>
          </div>
          <button
            onClick={() => setShowAddTradeModal(false)}
            className="p-1.5 rounded-lg hover:bg-[#f6f5fb] text-[#646880] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 flex gap-1 border-b border-[#e7e5f2] bg-[#faf9fe]">
          {(
            [
              ['manual', 'Manual Entry'],
              ['csv', 'CSV Import'],
              ['sync', 'Auto-Sync Broker'],
              ['dhan', 'Dhan API (Live)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-4 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                tab === id
                  ? 'border-[#6d3df5] text-[#6d3df5]'
                  : 'border-transparent text-[#646880] hover:text-[#111322]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {tab === 'manual' && (
            <form onSubmit={submitManual} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="col-span-2 text-xs font-medium text-[#646880]">
                  Account
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.broker})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Symbol
                  <input
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono uppercase text-[#111322]"
                  />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Side
                  <select
                    value={side}
                    onChange={(e) => setSide(e.target.value as TradeSide)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]"
                  >
                    <option value="LONG">LONG</option>
                    <option value="SHORT">SHORT</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <label className="text-xs font-medium text-[#646880]">
                  Asset
                  <select
                    value={assetClass}
                    onChange={(e) => setAssetClass(e.target.value as AssetClass)}
                    className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]"
                  >
                    <option value="stocks">Stocks</option>
                    <option value="options">Options</option>
                    <option value="futures">Futures</option>
                    <option value="forex">Forex</option>
                    <option value="crypto">Crypto</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Qty
                  <input type="number" step="any" value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Entry
                  <input type="number" step="any" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Exit
                  <input type="number" step="any" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Fees ($)
                  <input type="number" step="any" value={fees} onChange={(e) => setFees(e.target.value)} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono text-[#111322]" />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="text-xs font-medium text-[#646880]">
                  Stop Loss
                  <input type="number" step="any" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Take Profit
                  <input type="number" step="any" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#e7e5f2] text-sm font-mono text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Entry Time
                  <input type="datetime-local" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} className="mt-1 w-full px-2 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Exit Time
                  <input type="datetime-local" value={exitTime} onChange={(e) => setExitTime(e.target.value)} className="mt-1 w-full px-2 py-2 rounded-lg border border-[#e7e5f2] text-xs text-[#111322]" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="text-xs font-medium text-[#646880]">
                  Playbook Setup
                  <select value={playbookId} onChange={(e) => setPlaybookId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]">
                    <option value="">None</option>
                    {playbooks.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Emotion
                  <select value={emotion} onChange={(e) => setEmotion(e.target.value as Trade['emotion'])} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]">
                    {['Calm', 'Focused', 'Confident', 'FOMO', 'Frustrated', 'Hesitant', 'Overconfident'].map((em) => (
                      <option key={em} value={em}>{em}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Execution Rating
                  <select value={rating} onChange={(e) => setRating(Number(e.target.value) as Trade['rating'])} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]">
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} / 5 Stars</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-medium text-[#646880]">
                  Tags (comma-separated)
                  <input value={tags} onChange={(e) => setTags(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]" />
                </label>
                <label className="text-xs font-medium text-[#646880]">
                  Mistakes (comma-separated)
                  <input value={mistakes} onChange={(e) => setMistakes(e.target.value)} placeholder="e.g. Chased Entry, Oversizing" className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]" />
                </label>
              </div>

              <label className="block text-xs font-medium text-[#646880]">
                Trade Notes
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Why did you take this setup? What could be executed better?"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddTradeModal(false)} className="px-4 py-2 rounded-lg border border-[#e7e5f2] text-xs font-semibold text-[#646880] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer">
                  Save Trade
                </button>
              </div>
            </form>
          )}

          {tab === 'csv' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs text-[#646880]">
                  Paste CSV rows or upload a broker export file (auto-maps headers like symbol, side, qty, entry, exit, pnl, date).
                </div>
                <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e7e5f2] bg-[#f6f5fb] hover:bg-violet-50 text-xs font-semibold text-[#6d3df5] cursor-pointer shrink-0 ml-3">
                  <Upload className="w-3.5 h-3.5" />
                  Upload File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setCsvText(String(reader.result ?? ''));
                      reader.readAsText(file);
                    }}
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-[#646880]">
                Target Account
                <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-sm text-[#111322]">
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.broker})</option>
                  ))}
                </select>
              </label>

              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 rounded-lg border border-[#e7e5f2] font-mono text-xs text-[#111322]"
              />

              <div className="bg-[#faf9fe] border border-[#e7e5f2] rounded-xl p-3">
                <div className="text-xs font-semibold text-[#111322] mb-2">
                  Preview ({previewTrades.length} trades detected)
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {previewTrades.map((t) => (
                    <div key={t.id} className="flex items-center justify-between text-xs font-mono py-1 border-b border-[#efedf7] last:border-0">
                      <span className="font-semibold">{t.symbol} <span className={t.side === 'LONG' ? 'text-emerald-600' : 'text-rose-600'}>{t.side}</span> × {t.qty}</span>
                      <span className={t.netPnl >= 0 ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                        {t.netPnl >= 0 ? '+' : ''}${t.netPnl.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button onClick={() => setShowAddTradeModal(false)} className="px-4 py-2 rounded-lg border border-[#e7e5f2] text-xs font-semibold text-[#646880] cursor-pointer">
                  Cancel
                </button>
                <button
                  disabled={previewTrades.length === 0}
                  onClick={() => {
                    addTradesBulk(previewTrades);
                    setShowAddTradeModal(false);
                  }}
                  className="px-5 py-2 rounded-lg zella-gradient text-white text-xs font-semibold disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Import {previewTrades.length} Trades
                </button>
              </div>
            </div>
          )}

          {tab === 'sync' && (
            <div className="space-y-3">
              <p className="text-xs text-[#646880]">
                Connected brokerage &amp; prop firm feeds. Click Sync to pull simulated real-time fills directly into your journal and run Zella Auto-Tagger (`AT-02`).
              </p>
              {accounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between p-4 rounded-xl border border-[#e7e5f2] bg-[#faf9fe]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: acc.color }} />
                      <span className="font-semibold text-sm text-[#111322]">{acc.name}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        Connected
                      </span>
                    </div>
                    <div className="text-xs text-[#646880] mt-0.5">
                      {acc.broker} · {acc.type} · Last sync {new Date(acc.lastSynced).toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      syncBroker(acc.id);
                      setShowAddTradeModal(false);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141026] text-white text-xs font-semibold hover:bg-[#2c2350] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Now
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'dhan' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-emerald-600" /> DhanHQ v2 Live Sync (NSE / BSE / F&amp;O / MCX)
                </div>
                <p>
                  Pulls your executed trade legs through the local read-only proxy (<code className="font-mono bg-white px-1 rounded">npm run dhan-proxy</code>), matches BUY/SELL legs via FIFO, and sums exact STT, Brokerage, GST, SEBI &amp; Stamp Duty charges.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={dhanBusy}
                  onClick={async () => {
                    const cfg = loadDhanConfig();
                    if (!cfg.accessToken.trim()) {
                      setShowAddTradeModal(false);
                      setRoute('integrations');
                      pushToast('Add your Dhan access token in AI & MCP Sync.', 'info');
                      return;
                    }
                    setDhanBusy(true);
                    try {
                      const legs = await fetchDhanTrades(cfg, 'today');
                      const { trades: matched } = convertDhanLegsToTrades(legs, accountId);
                      addTradesBulk(matched);
                      setShowAddTradeModal(false);
                    } catch (err) {
                      pushToast(err instanceof Error ? err.message : 'Dhan sync failed', 'warning');
                    } finally {
                      setDhanBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${dhanBusy ? 'animate-spin' : ''}`} />
                  Sync Today&apos;s Dhan Tradebook
                </button>
                <button
                  onClick={() => {
                    setShowAddTradeModal(false);
                    setRoute('integrations');
                  }}
                  className="px-4 py-2 rounded-lg border border-[#e7e5f2] bg-white text-xs font-semibold text-[#111322] cursor-pointer"
                >
                  Configure Token &amp; Date Range →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
