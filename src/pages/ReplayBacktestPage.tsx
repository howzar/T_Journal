import React, { useEffect, useMemo, useState } from 'react';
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
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { formatCurrency, formatPct } from '../utils/analytics';

interface ReplayBar {
  idx: number;
  time: string;
  price: number;
}

export const ReplayBacktestPage: React.FC = () => {
  const { trades, selectedTradeId, hideAmounts } = useJournal();
  const [mode, setMode] = useState<'replay' | 'backtest'>('replay');

  // --- Trade Replay state ---
  const [tradeId, setTradeId] = useState<string>(selectedTradeId ?? trades[0]?.id ?? '');
  const trade = useMemo(() => trades.find((t) => t.id === tradeId) ?? trades[0], [trades, tradeId]);

  const bars: ReplayBar[] = useMemo(() => {
    if (!trade) return [];
    const total = 36;
    const seedBase = trade.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    let r = seedBase;
    const rand = () => {
      r = (r * 9301 + 49297) % 233280;
      return r / 233280;
    };
    const out: ReplayBar[] = [];
    const spread = Math.max(Math.abs(trade.exitPrice - trade.entryPrice), Math.abs(trade.entryPrice - trade.stopLoss), trade.entryPrice * 0.004);
    for (let i = 0; i < total; i++) {
      let price: number;
      if (i < 6) {
        price = trade.entryPrice - (trade.side === 'LONG' ? 1 : -1) * spread * (0.25 - i * 0.04) + (rand() - 0.5) * spread * 0.15;
      } else if (i <= 28) {
        const prog = (i - 6) / 22;
        const lin = trade.entryPrice + (trade.exitPrice - trade.entryPrice) * prog;
        price = lin + (rand() - 0.5) * spread * 0.45 * Math.sin(prog * Math.PI);
      } else {
        price = trade.exitPrice + (rand() - 0.5) * spread * 0.3;
      }
      if (i === 6) price = trade.entryPrice;
      if (i === 28) price = trade.exitPrice;
      out.push({ idx: i, time: `Bar ${i + 1}`, price: Math.round(price * 100) / 100 });
    }
    return out;
  }, [trade]);

  const [cursor, setCursor] = useState(14);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(450);

  useEffect(() => {
    if (!playing || mode !== 'replay') return;
    const timer = setInterval(() => {
      setCursor((c) => {
        if (c >= bars.length - 1) {
          setPlaying(false);
          return c;
        }
        return c + 1;
      });
    }, speedMs);
    return () => clearInterval(timer);
  }, [playing, speedMs, bars.length, mode]);

  const currentBar = bars[cursor];
  const livePnl = useMemo(() => {
    if (!trade || !currentBar || cursor < 6) return 0;
    const effective = cursor >= 28 ? trade.exitPrice : currentBar.price;
    const ratio =
      trade.exitPrice !== trade.entryPrice
        ? (effective - trade.entryPrice) / (trade.exitPrice - trade.entryPrice)
        : 0;
    return Math.round(trade.netPnl * Math.max(-1.6, Math.min(2.2, ratio)) * 100) / 100;
  }, [trade, currentBar, cursor]);

  // --- Backtesting (BT-04) state ---
  const [strategyPrompt, setStrategyPrompt] = useState(
    'Backtest my Opening Range Breakout on /ES. Enter at 9:45, stop 3 pts, target 9 pts. Skip Fridays.'
  );
  const [btResult, setBtResult] = useState<{
    symbol: string;
    stopPts: number;
    targetPts: number;
    rr: number;
    skipFridays: boolean;
    trades: number;
    winRate: number;
    profitFactor: number;
    netPnl: number;
    maxDd: number;
    curve: { idx: number; equity: number }[];
    aiAdvice: string;
  } | null>(null);

  const runBacktest = (promptText = strategyPrompt) => {
    const q = promptText.toLowerCase();
    const symMatch = promptText.match(/\/?(ES|NQ|MES|MNQ|SPY|QQQ|NVDA|AAPL|EURUSD)/i);
    const symbol = symMatch ? symMatch[1].toUpperCase() : 'ES';
    const stopMatch = q.match(/stop\s+(\d+(?:\.\d+)?)/);
    const targetMatch = q.match(/target\s+(\d+(?:\.\d+)?)/);
    const stopPts = stopMatch ? Number(stopMatch[1]) : 3;
    const targetPts = targetMatch ? Number(targetMatch[1]) : 9;
    const rr = targetPts / Math.max(0.5, stopPts);
    const skipFridays = q.includes('skip friday');

    // Deterministic seeded simulation based on inputs
    let seed = symbol.charCodeAt(0) * 97 + Math.round(stopPts * 13) + Math.round(targetPts * 7) + (skipFridays ? 41 : 0);
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const count = skipFridays ? 268 : 331;
    const baseWinProb = Math.max(0.24, Math.min(0.68, 0.56 - (rr - 1.5) * 0.085 + (skipFridays ? 0.045 : 0)));
    const riskPerTrade = 250;
    let eq = 0;
    let peak = 0;
    let maxDd = 0;
    let wins = 0;
    let grossWin = 0;
    let grossLoss = 0;
    const curve: { idx: number; equity: number }[] = [{ idx: 0, equity: 0 }];
    for (let i = 1; i <= count; i++) {
      const won = rand() < baseWinProb;
      const delta = won ? riskPerTrade * rr * (0.9 + rand() * 0.2) : -riskPerTrade * (0.92 + rand() * 0.16);
      eq += delta;
      if (won) {
        wins++;
        grossWin += delta;
      } else {
        grossLoss += Math.abs(delta);
      }
      if (eq > peak) peak = eq;
      maxDd = Math.max(maxDd, peak - eq);
      if (i % 4 === 0 || i === count) curve.push({ idx: i, equity: Math.round(eq) });
    }
    const winRate = (wins / count) * 100;
    const pf = grossLoss > 0 ? grossWin / grossLoss : 2;
    const aiAdvice =
      pf >= 1.35
        ? `Strong statistical edge on **${symbol}** (${pf.toFixed(2)} PF at ${rr.toFixed(1)}R). ${skipFridays ? 'Skipping Fridays clearly improved stability.' : 'Try adding "Skip Fridays" to reduce chop drawdown.'}`
        : `Profit factor is modest (${pf.toFixed(2)}). Try tightening stop to **${Math.max(1, stopPts - 0.5)} pts**, extending target to **${targetPts + 3} pts**, and adding **Skip Fridays** to lift expectancy.`;

    setBtResult({
      symbol,
      stopPts,
      targetPts,
      rr,
      skipFridays,
      trades: count,
      winRate,
      profitFactor: pf,
      netPnl: Math.round(eq),
      maxDd: Math.round(maxDd),
      curve,
      aiAdvice,
    });
  };

  useEffect(() => {
    if (!btResult) runBacktest();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex bg-white p-1.5 rounded-xl border border-[#e7e5f2] w-fit gap-1">
        <button
          onClick={() => setMode('replay')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${mode === 'replay' ? 'bg-[#141026] text-white' : 'text-[#646880]'}`}
        >
          Trade Replay
        </button>
        <button
          onClick={() => setMode('backtest')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5 ${mode === 'backtest' ? 'bg-[#141026] text-white' : 'text-[#646880]'}`}
        >
          <Sparkles className="w-3.5 h-3.5 text-pink-400" />
          BT-04 Backtester
        </button>
      </div>

      {mode === 'replay' && !trade && (
        <div className="zella-card p-12 text-center space-y-2">
          <p className="text-sm font-semibold text-[#111322]">No trades to replay yet</p>
          <p className="text-xs text-[#646880]">Sync your Dhan account or switch to <strong>BT-04 Backtester</strong> above to simulate a strategy.</p>
        </div>
      )}

      {mode === 'replay' && trade && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-9 zella-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <select
                    value={tradeId}
                    onChange={(e) => {
                      setTradeId(e.target.value);
                      setCursor(6);
                      setPlaying(false);
                    }}
                    className="font-mono font-bold text-sm px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] bg-[#faf9fe]"
                  >
                    {trades.slice(0, 30).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.entryTime.slice(0, 10)} · {t.symbol} {t.side} ({formatCurrency(t.netPnl, hideAmounts, true)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-[11px] text-[#646880] mt-1 font-mono">
                  Entry Bar 7 ({trade.entryPrice.toFixed(2)}) · Exit Bar 29 ({trade.exitPrice.toFixed(2)}) · SL {trade.stopLoss.toFixed(2)} · TP {trade.takeProfit.toFixed(2)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase text-[#646880] font-semibold">
                  {cursor < 6 ? 'PRE-ENTRY' : cursor >= 28 ? 'CLOSED' : 'IN POSITION'}
                </div>
                <div className={`font-mono font-bold text-2xl ${livePnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {formatCurrency(livePnl, hideAmounts, true)}
                </div>
              </div>
            </div>

            <div className="h-[320px] rounded-xl border border-[#efedf7] bg-[#faf9fe] p-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={bars.slice(0, cursor + 1)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5f2" />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#646880' }} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10, fill: '#646880' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke={livePnl >= 0 ? '#16a34a' : '#dc2626'}
                    fill={livePnl >= 0 ? '#16a34a' : '#dc2626'}
                    fillOpacity={0.14}
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Playback controls */}
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => { setPlaying(false); setCursor(0); }} className="p-2 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer"><RotateCcw className="w-4 h-4" /></button>
              <button onClick={() => setCursor((c) => Math.max(0, c - 1))} className="p-2 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer"><SkipBack className="w-4 h-4" /></button>
              <button onClick={() => setPlaying((p) => !p)} className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {playing ? 'Pause' : 'Play Replay'}
              </button>
              <button onClick={() => setCursor((c) => Math.min(bars.length - 1, c + 1))} className="p-2 rounded-lg border border-[#e7e5f2] hover:bg-[#f6f5fb] cursor-pointer"><SkipForward className="w-4 h-4" /></button>

              <input
                type="range"
                min="0"
                max={bars.length - 1}
                value={cursor}
                onChange={(e) => setCursor(Number(e.target.value))}
                className="flex-1 accent-[#6d3df5]"
              />

              <select
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-[#e7e5f2] text-xs font-mono"
              >
                <option value={900}>0.5x</option>
                <option value={450}>1x</option>
                <option value={220}>2x</option>
                <option value={100}>4x</option>
              </select>
            </div>
          </div>

          <div className="xl:col-span-3 zella-card p-5 space-y-3 text-xs">
            <h3 className="font-display font-bold text-sm">Replay Telemetry</h3>
            {[
              ['Symbol', `${trade.symbol} (${trade.side})`],
              ['Current Price', currentBar?.price.toFixed(2) ?? '—'],
              ['MAE (Risk Heat)', formatCurrency(trade.mae, hideAmounts)],
              ['MFE (Peak Move)', formatCurrency(trade.mfe, hideAmounts)],
              ['Realized R', `${trade.rMultiple >= 0 ? '+' : ''}${trade.rMultiple.toFixed(2)}R`],
              ['Final Net P&L', formatCurrency(trade.netPnl, hideAmounts, true)],
            ].map(([k, v]) => (
              <div key={k} className="p-2.5 rounded-lg bg-[#faf9fe] border border-[#efedf7] flex justify-between">
                <span className="text-[#646880]">{k}</span>
                <span className="font-mono font-bold text-[#111322]">{v}</span>
              </div>
            ))}
            <div className="p-3 rounded-lg bg-violet-50 border border-violet-200 text-[#111322] leading-relaxed">
              <div className="font-semibold text-[#6d3df5] text-[10px] uppercase mb-1">Trade Notes</div>
              {trade.notes}
            </div>
          </div>
        </div>
      )}

      {mode === 'backtest' && (
        <div className="space-y-4">
          <div className="zella-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6d3df5] uppercase tracking-wide">
              <Sparkles className="w-4 h-4" /> BT-04 · Plain-English Strategy Backtester
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={strategyPrompt}
                onChange={(e) => setStrategyPrompt(e.target.value)}
                placeholder="Describe your strategy in plain English…"
                className="flex-1 px-4 py-2.5 rounded-xl border border-[#e7e5f2] bg-[#faf9fe] text-sm outline-none focus:border-[#6d3df5]"
              />
              <button
                onClick={() => runBacktest()}
                className="px-5 py-2.5 rounded-xl zella-gradient text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Run Backtest
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Backtest ORB on /ES. Enter at 9:45, stop 3 pts, target 9 pts. Skip Fridays.',
                'Test VWAP Bounce on NQ. Stop 8 pts, target 20 pts.',
                'Test SPY breakout. Stop 2 pts, target 4 pts.',
              ].map((preset) => (
                <button
                  key={preset}
                  onClick={() => {
                    setStrategyPrompt(preset);
                    runBacktest(preset);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#f6f5fb] hover:bg-violet-50 border border-[#e7e5f2] text-[#646880] cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {btResult && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-8 zella-card p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    ['Simulated Trades', String(btResult.trades)],
                    ['Win Rate', formatPct(btResult.winRate)],
                    ['Profit Factor', btResult.profitFactor.toFixed(2)],
                    ['Net P&L', formatCurrency(btResult.netPnl, hideAmounts, true)],
                  ].map(([k, v]) => (
                    <div key={k} className="p-3 rounded-xl bg-[#faf9fe] border border-[#efedf7]">
                      <div className="text-[10px] text-[#646880]">{k}</div>
                      <div className="font-mono font-bold text-lg text-[#111322]">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={btResult.curve}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
                      <XAxis dataKey="idx" tick={{ fontSize: 10, fill: '#646880' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#646880' }} />
                      <Tooltip formatter={(v: number) => [formatCurrency(v, hideAmounts, true), 'Sim Equity']} />
                      <Area
                        type="monotone"
                        dataKey="equity"
                        stroke={btResult.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                        fill={btResult.netPnl >= 0 ? '#16a34a' : '#dc2626'}
                        fillOpacity={0.18}
                        strokeWidth={2.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xl:col-span-4 zella-card p-5 bg-[#141026] text-white flex flex-col justify-between space-y-4">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5 mb-2">
                    <Sparkles className="w-3.5 h-3.5 text-pink-400" /> Zella AI Optimization
                  </div>
                  <div className="text-xs leading-relaxed text-slate-200">{btResult.aiAdvice.replace(/\*\*/g, '')}</div>
                  <div className="mt-4 space-y-2 text-xs font-mono">
                    <div className="flex justify-between py-1.5 border-b border-white/10"><span className="text-slate-400">Parsed Ticker</span><span>{btResult.symbol}</span></div>
                    <div className="flex justify-between py-1.5 border-b border-white/10"><span className="text-slate-400">Stop / Target</span><span>{btResult.stopPts} / {btResult.targetPts} pts ({btResult.rr.toFixed(1)}R)</span></div>
                    <div className="flex justify-between py-1.5 border-b border-white/10"><span className="text-slate-400">Max Drawdown</span><span className="text-rose-400">{formatCurrency(-btResult.maxDd, hideAmounts)}</span></div>
                    <div className="flex justify-between py-1.5"><span className="text-slate-400">Friday Filter</span><span>{btResult.skipFridays ? 'ON' : 'OFF'}</span></div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    const next = `Backtest ORB on /${btResult.symbol}. Stop ${Math.max(1, btResult.stopPts - 0.5)} pts, target ${btResult.targetPts + 3} pts. Skip Fridays.`;
                    setStrategyPrompt(next);
                    runBacktest(next);
                  }}
                  className="w-full py-2.5 rounded-xl zella-gradient text-white text-xs font-semibold cursor-pointer"
                >
                  Apply AI Tweak &amp; Re-Run
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
