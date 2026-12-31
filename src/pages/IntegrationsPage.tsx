import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Key,
  Plug,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { BROKER_CATALOG } from '../data/seed';
import { AIProviderType } from '../types';
import { computePlaybookStats } from '../utils/analytics';
import {
  convertDhanLegsToTrades,
  DhanConfig,
  DhanFundLimit,
  DhanRawTrade,
  fetchDhanTrades,
  loadDhanConfig,
  saveDhanConfig,
  testDhanConnection,
} from '../utils/dhan';

const SAMPLE_DHAN_JSON = `[
  {
    "exchangeTradeId": "DH-9001",
    "transactionType": "BUY",
    "exchangeSegment": "NSE_FNO",
    "productType": "INTRADAY",
    "tradingSymbol": "NIFTY26DEC24500CE",
    "tradedQuantity": 75,
    "tradedPrice": 112.40,
    "exchangeTime": "2026-12-30 09:42:10",
    "brokerageCharges": 20,
    "stt": 4.2,
    "serviceTax": 4.1,
    "exchangeTransactionCharges": 3.0,
    "stampDuty": 0.25
  },
  {
    "exchangeTradeId": "DH-9002",
    "transactionType": "SELL",
    "exchangeSegment": "NSE_FNO",
    "productType": "INTRADAY",
    "tradingSymbol": "NIFTY26DEC24500CE",
    "tradedQuantity": 75,
    "tradedPrice": 146.80,
    "exchangeTime": "2026-12-30 10:18:45",
    "brokerageCharges": 20,
    "stt": 11.0,
    "serviceTax": 4.1,
    "exchangeTransactionCharges": 3.5,
    "stampDuty": 0
  }
]`;

export const IntegrationsPage: React.FC = () => {
  const {
    aiSettings,
    updateAISettings,
    accounts,
    addAccount,
    addTradesBulk,
    trades,
    playbooks,
    rules,
    stats,
    pushToast,
    resetDemoData,
    clearNonDhanTrades,
    dhanAutoSyncEnabled,
    setDhanAutoSyncEnabled,
    dhanLastAutoSync,
    dhanLastAutoSyncStatus,
    dhanNextAutoSync,
  } = useJournal();

  const [mcpClient, setMcpClient] = useState<'claude' | 'cursor' | 'chatgpt' | 'antigravity'>('claude');
  const [brokerQuery, setBrokerQuery] = useState('');
  const [copied, setCopied] = useState(false);

  // DhanHQ v2 integration state
  const [dhanCfg, setDhanCfg] = useState<DhanConfig>(loadDhanConfig);
  const [dhanMode, setDhanMode] = useState<'history' | 'today'>('history');
  const [dhanBusy, setDhanBusy] = useState(false);
  const [dhanStatus, setDhanStatus] = useState<string>('');
  const [dhanFunds, setDhanFunds] = useState<DhanFundLimit | null>(null);
  const [dhanJson, setDhanJson] = useState(SAMPLE_DHAN_JSON);
  const [showJsonImport, setShowJsonImport] = useState(false);

  const updateDhan = (patch: Partial<DhanConfig>) => {
    const next = { ...dhanCfg, ...patch };
    setDhanCfg(next);
    saveDhanConfig(next);
  };

  const getOrCreateDhanAccountId = () => {
    const existing = accounts.find((a) => a.broker.toLowerCase().includes('dhan'));
    if (existing) return existing.id;
    const created = addAccount({
      name: `Dhan Trading (${dhanCfg.clientId || 'Live'})`,
      broker: 'Dhan (DhanHQ v2)',
      type: 'Live',
      currency: 'INR',
      startingBalance: Math.round(
        Number(dhanFunds?.availabelBalance ?? dhanFunds?.availableBalance ?? 100000)
      ),
      color: '#16a34a',
    });
    return created.id;
  };

  const handleTestDhan = async () => {
    setDhanBusy(true);
    setDhanStatus('');
    try {
      const funds = await testDhanConnection(dhanCfg);
      setDhanFunds(funds);
      const bal = funds.availabelBalance ?? funds.availableBalance ?? 0;
      setDhanStatus(`Connected! Available Balance: ₹${Number(bal).toLocaleString('en-IN')}`);
      pushToast('DhanHQ v2 connection verified!');
    } catch (err) {
      setDhanStatus(
        `Connection failed: ${err instanceof Error ? err.message : String(err)}. Ensure local proxy is running: npm run dhan-proxy`
      );
      pushToast('Dhan connection failed — check proxy & token.', 'warning');
    } finally {
      setDhanBusy(false);
    }
  };

  const handleSyncDhan = async () => {
    setDhanBusy(true);
    setDhanStatus('');
    try {
      const rawLegs = await fetchDhanTrades(dhanCfg, dhanMode);
      const targetAccId = getOrCreateDhanAccountId();
      const { trades: matched, openLegsCount } = convertDhanLegsToTrades(rawLegs, targetAccId);
      if (matched.length === 0) {
        setDhanStatus(
          `Fetched ${rawLegs.length} execution leg(s), 0 closed round-trip trades matched (${openLegsCount} open leg(s)).`
        );
      } else {
        addTradesBulk(matched);
        setDhanStatus(
          `Synced ${matched.length} closed round-trip trade(s) from ${rawLegs.length} Dhan execution leg(s) (${openLegsCount} open).`
        );
      }
    } catch (err) {
      setDhanStatus(
        `Sync failed: ${err instanceof Error ? err.message : String(err)}. Start proxy with: npm run dhan-proxy`
      );
      pushToast('Dhan sync failed.', 'warning');
    } finally {
      setDhanBusy(false);
    }
  };

  const handleImportDhanJson = () => {
    try {
      const parsed = JSON.parse(dhanJson);
      const legs: DhanRawTrade[] = Array.isArray(parsed) ? parsed : parsed?.data || [];
      const targetAccId = getOrCreateDhanAccountId();
      const { trades: matched, openLegsCount } = convertDhanLegsToTrades(legs, targetAccId);
      addTradesBulk(matched);
      setDhanStatus(
        `Imported ${matched.length} round-trip trade(s) from Dhan JSON (${openLegsCount} open leg(s)).`
      );
    } catch (err) {
      setDhanStatus(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const mcpSnippet = useMemo(() => {
    const serverPath = 'c:/Project/T_Journal/mcp-server/zella-mcp.mjs';
    const dataPath = 'c:/Project/T_Journal/zellajournal-context.json';
    if (mcpClient === 'claude' || mcpClient === 'cursor' || mcpClient === 'antigravity') {
      return JSON.stringify(
        {
          mcpServers: {
            zellajournal: {
              command: 'node',
              args: [serverPath, dataPath],
            },
          },
        },
        null,
        2
      );
    }
    return `Connect ChatGPT / Custom GPT Actions:\n1. Click "Export Live Context JSON" below.\n2. Upload zellajournal-context.json to ChatGPT or run the local MCP server:\n   node "${serverPath}" "${dataPath}"\n3. Ask: "Which setup is leaking money before 10:00 ET?"`;
  }, [mcpClient]);

  const copySnippet = async () => {
    await navigator.clipboard.writeText(mcpSnippet);
    setCopied(true);
    pushToast('Copied MCP configuration snippet!');
    setTimeout(() => setCopied(false), 1800);
  };

  const exportContextJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      summary: stats,
      playbooks: computePlaybookStats(trades, playbooks).map((p) => ({
        name: p.playbook.name,
        trades: p.stats.totalTrades,
        netPnl: p.stats.netPnl,
        winRate: p.stats.winRate,
        profitFactor: p.stats.profitFactor,
        avgR: p.stats.avgR,
      })),
      rules,
      trades,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zellajournal-context.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported zellajournal-context.json for MCP server!');
  };

  const filteredBrokers = BROKER_CATALOG.filter((b) =>
    `${b.name} ${b.category} ${b.mode}`.toLowerCase().includes(brokerQuery.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* BYOK AI Provider Config */}
      <div className="zella-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#111322] flex items-center gap-2">
              <Key className="w-4 h-4 text-[#6d3df5]" /> Zella AI Provider Integration (BYOK)
            </h2>
            <p className="text-xs text-[#646880] mt-0.5">
              Use the zero-config Local Zella Engine or connect Gemini, OpenAI, Anthropic, or any local OpenAI-compatible model (Ollama / LM Studio / OpenRouter).
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 uppercase">
            Keys stored locally only
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-[#646880]">
            AI Provider
            <select
              value={aiSettings.provider}
              onChange={(e) => {
                const provider = e.target.value as AIProviderType;
                const defaultModel =
                  provider === 'gemini'
                    ? 'gemini-2.5-flash'
                    : provider === 'openai'
                    ? 'gpt-4o-mini'
                    : provider === 'anthropic'
                    ? 'claude-3-5-sonnet-20241022'
                    : provider === 'custom'
                    ? 'llama3.2'
                    : 'local-statistical';
                updateAISettings({ provider, model: defaultModel });
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs bg-white text-[#111322]"
            >
              <option value="local">Built-in Local Zella Engine (Free)</option>
              <option value="gemini">Google Gemini API</option>
              <option value="openai">OpenAI API</option>
              <option value="anthropic">Anthropic Claude API</option>
              <option value="custom">Custom OpenAI-Compatible</option>
            </select>
          </label>

          <label className="text-xs font-semibold text-[#646880]">
            Model
            <input
              value={aiSettings.model}
              onChange={(e) => updateAISettings({ model: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
            />
          </label>

          <label className="text-xs font-semibold text-[#646880]">
            API Key {aiSettings.provider === 'local' ? '(Not needed)' : ''}
            <input
              type="password"
              disabled={aiSettings.provider === 'local'}
              value={aiSettings.apiKey}
              onChange={(e) => updateAISettings({ apiKey: e.target.value })}
              placeholder={aiSettings.provider === 'local' ? 'Using built-in engine' : 'Paste API key…'}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322] disabled:bg-slate-100"
            />
          </label>

          <label className="text-xs font-semibold text-[#646880]">
            Base URL (Custom / OpenAI)
            <input
              disabled={aiSettings.provider !== 'custom' && aiSettings.provider !== 'openai'}
              value={aiSettings.baseUrl}
              onChange={(e) => updateAISettings({ baseUrl: e.target.value })}
              placeholder="http://localhost:11434/v1"
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322] disabled:bg-slate-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={aiSettings.allowWriteTools}
              onChange={(e) => updateAISettings({ allowWriteTools: e.target.checked })}
              className="accent-[#6d3df5] w-4 h-4"
            />
            Allow Zella AI to write back (tag trades, add rules, create notes)
          </label>
          <label className="flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={aiSettings.autoRunTaggerOnImport}
              onChange={(e) => updateAISettings({ autoRunTaggerOnImport: e.target.checked })}
              className="accent-[#6d3df5] w-4 h-4"
            />
            Auto-run Auto-Tagging Agent (AT-02) after CSV imports
          </label>
        </div>
      </div>

      {/* MCP Connector Hub (mirrors tradezella.com/mcp!) */}
      <div className="zella-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#111322] flex items-center gap-2">
              <Plug className="w-4 h-4 text-[#6d3df5]" /> ZellaJournal MCP Server (Claude · ChatGPT · Cursor · Antigravity)
            </h2>
            <p className="text-xs text-[#646880] mt-0.5">
              This project ships a real standalone stdio MCP server at <code className="font-mono bg-violet-50 px-1 rounded text-violet-700">mcp-server/zella-mcp.mjs</code> exposing <code className="font-mono">list_trades</code>, <code className="font-mono">get_strategy_stats</code>, and <code className="font-mono">run_report</code>.
            </p>
          </div>
          <button
            onClick={exportContextJSON}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Live Context JSON
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['claude', 'cursor', 'antigravity', 'chatgpt'] as const).map((c) => (
            <button
              key={c}
              onClick={() => setMcpClient(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                mcpClient === c ? 'bg-[#141026] text-white' : 'bg-[#f6f5fb] text-[#646880]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="relative rounded-xl bg-[#0e0b1d] text-emerald-300 p-4 font-mono text-xs overflow-x-auto">
          <button
            onClick={copySnippet}
            className="absolute right-3 top-3 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[10px] font-sans font-semibold flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <pre>{mcpSnippet}</pre>
        </div>
      </div>

      {/* Supported Brokers Directory */}
      <div className="zella-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#111322] flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600" /> DhanHQ v2 Live API Integration (NSE · BSE · F&amp;O · MCX)
            </h2>
            <p className="text-xs text-[#646880] mt-0.5">
              Read-only sync using <code className="font-mono bg-emerald-50 text-emerald-700 px-1 rounded">api.dhan.co/v2</code> — pulls Tradebook / Trade History, pairs BUY/SELL legs via FIFO, and sums exact charges (Brokerage, STT, SEBI, GST, Exchange &amp; Stamp Duty).
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 uppercase">
            Read-Only · Local Proxy
          </span>
        </div>

        <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-emerald-950">
            <input
              type="checkbox"
              checked={dhanAutoSyncEnabled}
              onChange={(e) => setDhanAutoSyncEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 cursor-pointer"
            />
            <span>Auto-sync Dhan every 30 min (09:30 AM – 4:00 PM IST, Mon–Fri)</span>
          </label>
          <div className="font-mono text-[11px] text-emerald-800 flex flex-wrap items-center gap-3">
            <span>Next: <strong>{dhanAutoSyncEnabled ? dhanNextAutoSync : 'Paused'}</strong></span>
            {dhanLastAutoSync && (
              <span className="text-emerald-700/80">
                Last: {new Date(dhanLastAutoSync).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <div className="w-full text-[11px] text-emerald-800/90 font-mono">
            Status: {dhanLastAutoSyncStatus}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#0e0b1d] text-emerald-300 font-mono text-[11px] flex flex-wrap items-center justify-between gap-2">
          <span>Start CORS proxy before syncing: <strong>npm run dhan-proxy</strong> (http://127.0.0.1:8787)</span>
          <button
            onClick={() => {
              navigator.clipboard.writeText('npm run dhan-proxy');
              pushToast('Copied "npm run dhan-proxy"');
            }}
            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-sans text-[10px] font-semibold cursor-pointer"
          >
            Copy Command
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-[#646880]">
            Dhan Client ID
            <input
              value={dhanCfg.clientId}
              onChange={(e) => updateDhan({ clientId: e.target.value })}
              placeholder="e.g. 1100123456"
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
            />
          </label>
          <label className="text-xs font-semibold text-[#646880] lg:col-span-2">
            JWT Access Token (optional if set in <code className="font-mono text-[10px]">.env</code>)
            <input
              type="password"
              value={dhanCfg.accessToken}
              onChange={(e) => updateDhan({ accessToken: e.target.value })}
              placeholder="Leave blank to use DHAN_ACCESS_TOKEN from .env…"
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
            />
          </label>
          <label className="text-xs font-semibold text-[#646880]">
            Local Proxy URL
            <input
              value={dhanCfg.proxyUrl}
              onChange={(e) => updateDhan({ proxyUrl: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-[#646880]">
            Sync Mode
            <select
              value={dhanMode}
              onChange={(e) => setDhanMode(e.target.value as 'today' | 'history')}
              className="mt-1 block px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs bg-white text-[#111322]"
            >
              <option value="history">Trade History (Date Range)</option>
              <option value="today">Today&apos;s Tradebook (/v2/trades)</option>
            </select>
          </label>
          {dhanMode === 'history' && (
            <>
              <label className="text-xs font-semibold text-[#646880]">
                From Date
                <input
                  type="date"
                  value={dhanCfg.fromDate}
                  onChange={(e) => updateDhan({ fromDate: e.target.value })}
                  className="mt-1 block px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
                />
              </label>
              <label className="text-xs font-semibold text-[#646880]">
                To Date
                <input
                  type="date"
                  value={dhanCfg.toDate}
                  onChange={(e) => updateDhan({ toDate: e.target.value })}
                  className="mt-1 block px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs font-mono text-[#111322]"
                />
              </label>
            </>
          )}
          <button
            disabled={dhanBusy}
            onClick={handleTestDhan}
            className="px-4 py-2 rounded-lg border border-[#e7e5f2] bg-[#faf9fe] hover:bg-violet-50 text-xs font-semibold text-[#111322] disabled:opacity-40 cursor-pointer"
          >
            Test Fund Limit
          </button>
          <button
            disabled={dhanBusy}
            onClick={handleSyncDhan}
            className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dhanBusy ? 'animate-spin' : ''}`} />
            Sync Dhan Trades
          </button>
          <button
            onClick={() => setShowJsonImport((v) => !v)}
            className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer"
          >
            {showJsonImport ? 'Hide JSON Paste' : 'Paste Dhan JSON'}
          </button>
        </div>

        {dhanStatus && (
          <div className={`p-3 rounded-lg text-xs font-medium border ${dhanStatus.includes('failed') || dhanStatus.includes('Invalid') ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
            {dhanStatus}
          </div>
        )}

        {showJsonImport && (
          <div className="space-y-2 pt-2 border-t border-[#efedf7]">
            <div className="text-[11px] text-[#646880]">
              Zero-proxy fallback: paste raw JSON returned by <code className="font-mono">/v2/trades</code> or <code className="font-mono">/v2/trades/from/to/page</code> (includes sample NIFTY CE round-trip below to test immediately).
            </div>
            <textarea
              rows={7}
              value={dhanJson}
              onChange={(e) => setDhanJson(e.target.value)}
              className="w-full p-3 rounded-xl border border-[#e7e5f2] font-mono text-[11px] bg-[#faf9fe]"
            />
            <button
              onClick={handleImportDhanJson}
              className="px-4 py-2 rounded-lg bg-[#141026] text-white text-xs font-semibold cursor-pointer"
            >
              Match FIFO &amp; Import Dhan JSON
            </button>
          </div>
        )}
      </div>

      {/* Supported Brokers Directory */}
      <div className="zella-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-base text-[#111322] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#6d3df5]" /> Supported Brokers &amp; Prop Firms
          </h2>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#646880] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={brokerQuery}
              onChange={(e) => setBrokerQuery(e.target.value)}
              placeholder="Search broker or firm…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#e7e5f2] bg-[#faf9fe] text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {filteredBrokers.map((b) => (
            <div key={b.name} className="p-3 rounded-xl border border-[#e7e5f2] bg-[#faf9fe]">
              <div className="font-semibold text-xs text-[#111322]">{b.name}</div>
              <div className="text-[10px] text-[#646880] mt-0.5">{b.category}</div>
              <span className="inline-block mt-2 text-[9px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-[#6d3df5]">
                {b.mode}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Workspace Data Reset */}
      <div className="zella-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#646880]">
          All trades, notes, rules, playbooks, and AI settings persist locally in your browser.
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={clearNonDhanTrades}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear Non-Dhan Trades
          </button>
          <button
            onClick={resetDemoData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear All Trades
          </button>
        </div>
      </div>
    </div>
  );
};
