import {
  Account,
  DateRangeKey,
  Playbook,
  Trade,
  TradingRule,
  ZellaStats,
} from '../types';

export function formatCurrency(value: number, hideAmounts = false, showSign = false): string {
  if (hideAmounts) return showSign ? (value >= 0 ? '+$•••' : '-$•••') : '$•••';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs >= 1000 ? 0 : 2,
    maximumFractionDigits: abs >= 1000 ? 0 : 2,
  });
  if (value < 0) return `-$${formatted}`;
  if (showSign && value > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatCurrencyExact(value: number, hideAmounts = false, showSign = false): string {
  if (hideAmounts) return '$••••';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value < 0) return `-$${formatted}`;
  if (showSign && value > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatPct(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '0.0%';
  return `${value.toFixed(digits)}%`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function getTradeHoldMinutes(t: Trade): number {
  const diff = new Date(t.exitTime).getTime() - new Date(t.entryTime).getTime();
  return Math.max(1, Math.round(diff / 60000));
}

export function getTradeDate(t: Trade): string {
  return t.entryTime.slice(0, 10);
}

export function getTradeHour(t: Trade): number {
  return Number(t.entryTime.slice(11, 13));
}

export function getTradeStatus(t: Trade): 'WIN' | 'LOSS' | 'BE' {
  if (Math.abs(t.netPnl) <= Math.max(10, t.riskAmount * 0.08)) return 'BE';
  return t.netPnl > 0 ? 'WIN' : 'LOSS';
}

export function filterTrades(
  trades: Trade[],
  accountId: string | 'ALL',
  dateRange: DateRangeKey
): Trade[] {
  const nowRef = new Date('2026-12-31T23:59:59Z').getTime();
  const daysMap: Record<DateRangeKey, number> = {
    '7D': 7,
    '30D': 30,
    '90D': 90,
    YTD: 365,
    ALL: 36500,
  };
  const cutoff = nowRef - daysMap[dateRange] * 86400000;
  return trades.filter((t) => {
    if (accountId !== 'ALL' && t.accountId !== accountId) return false;
    if (dateRange !== 'ALL' && new Date(t.entryTime).getTime() < cutoff) return false;
    return true;
  });
}

export function computeDailyMap(trades: Trade[]) {
  const map = new Map<
    string,
    { date: string; netPnl: number; grossPnl: number; fees: number; trades: Trade[]; wins: number; losses: number }
  >();
  for (const t of trades) {
    const d = getTradeDate(t);
    const cur = map.get(d) || { date: d, netPnl: 0, grossPnl: 0, fees: 0, trades: [], wins: 0, losses: 0 };
    cur.netPnl += t.netPnl;
    cur.grossPnl += t.grossPnl;
    cur.fees += t.fees;
    cur.trades.push(t);
    const st = getTradeStatus(t);
    if (st === 'WIN') cur.wins++;
    else if (st === 'LOSS') cur.losses++;
    map.set(d, cur);
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function computeStats(trades: Trade[], startingEquity = 100000): ZellaStats {
  const sortedAsc = [...trades].sort((a, b) => a.entryTime.localeCompare(b.entryTime));
  const totalTrades = sortedAsc.length;
  let winners = 0;
  let losers = 0;
  let breakeven = 0;
  let netPnl = 0;
  let grossPnl = 0;
  let totalFees = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalR = 0;
  let largestWin = 0;
  let largestLoss = 0;
  let totalHold = 0;
  let winHold = 0;
  let lossHold = 0;

  let curWinStreak = 0;
  let curLossStreak = 0;
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;

  let eq = 0;
  let peak = 0;
  let maxDrawdown = 0;

  for (const t of sortedAsc) {
    netPnl += t.netPnl;
    grossPnl += t.grossPnl;
    totalFees += t.fees;
    totalR += t.rMultiple;
    const hold = getTradeHoldMinutes(t);
    totalHold += hold;

    eq += t.netPnl;
    if (eq > peak) peak = eq;
    const dd = peak - eq;
    if (dd > maxDrawdown) maxDrawdown = dd;

    const st = getTradeStatus(t);
    if (st === 'WIN') {
      winners++;
      grossProfit += t.netPnl;
      winHold += hold;
      if (t.netPnl > largestWin) largestWin = t.netPnl;
      curWinStreak++;
      curLossStreak = 0;
      if (curWinStreak > maxConsecutiveWins) maxConsecutiveWins = curWinStreak;
    } else if (st === 'LOSS') {
      losers++;
      grossLoss += Math.abs(t.netPnl);
      lossHold += hold;
      if (t.netPnl < largestLoss) largestLoss = t.netPnl;
      curLossStreak++;
      curWinStreak = 0;
      if (curLossStreak > maxConsecutiveLosses) maxConsecutiveLosses = curLossStreak;
    } else {
      breakeven++;
      curWinStreak = 0;
      curLossStreak = 0;
    }
  }

  const winRate = winners + losers > 0 ? (winners / (winners + losers)) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;
  const avgWin = winners > 0 ? grossProfit / winners : 0;
  const avgLoss = losers > 0 ? grossLoss / losers : 0;
  const avgWinLossRatio = avgLoss > 0 ? avgWin / avgLoss : avgWin > 0 ? 5 : 0;
  const expectancy = totalTrades > 0 ? netPnl / totalTrades : 0;
  const avgR = totalTrades > 0 ? totalR / totalTrades : 0;
  const maxDrawdownPct = startingEquity > 0 ? (maxDrawdown / startingEquity) * 100 : 0;
  const recoveryFactor = maxDrawdown > 0 ? netPnl / maxDrawdown : netPnl > 0 ? 5 : 0;

  const p = winRate / 100;
  const kellyPct = avgWinLossRatio > 0 ? (p - (1 - p) / avgWinLossRatio) * 100 : 0;

  const daily = computeDailyMap(sortedAsc);
  const tradingDays = daily.length;
  const winningDays = daily.filter((d) => d.netPnl > 15).length;
  const losingDays = daily.filter((d) => d.netPnl < -15).length;
  const breakevenDays = tradingDays - winningDays - losingDays;
  const dayWinRate = tradingDays > 0 ? (winningDays / tradingDays) * 100 : 0;
  const avgDailyPnl = tradingDays > 0 ? netPnl / tradingDays : 0;

  // Daily Sharpe estimate (annualized sqrt(252))
  let sharpeEstimate = 0;
  if (daily.length >= 2) {
    const mean = daily.reduce((s, d) => s + d.netPnl, 0) / daily.length;
    const variance =
      daily.reduce((s, d) => s + Math.pow(d.netPnl - mean, 2), 0) / (daily.length - 1);
    const std = Math.sqrt(variance);
    if (std > 0) sharpeEstimate = (mean / std) * Math.sqrt(252);
  }

  // Zella Score (0–100 composite across 6 axes)
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const winRateScore = clamp((winRate / 70) * 100);
  const profitFactorScore = clamp((Math.min(profitFactor, 3.0) / 2.6) * 100);
  const avgWinLossScore = clamp((Math.min(avgWinLossRatio, 2.5) / 2.0) * 100);
  const maxDrawdownScore = clamp(100 - maxDrawdownPct * 7);
  const recoveryScore = clamp((Math.min(Math.max(recoveryFactor, 0), 4) / 3.2) * 100);
  const consistencyScore = clamp((dayWinRate / 72) * 100);

  const zellaScore = totalTrades === 0
    ? 0
    : Math.round(
        (winRateScore * 0.2 +
          profitFactorScore * 0.24 +
          avgWinLossScore * 0.16 +
          maxDrawdownScore * 0.15 +
          recoveryScore * 0.12 +
          consistencyScore * 0.13) *
          100
      ) / 100;

  return {
    totalTrades,
    winners,
    losers,
    breakeven,
    winRate,
    netPnl,
    grossPnl,
    totalFees,
    grossProfit,
    grossLoss,
    profitFactor,
    avgWin,
    avgLoss,
    avgWinLossRatio,
    expectancy,
    avgR,
    totalR,
    maxDrawdown,
    maxDrawdownPct,
    recoveryFactor,
    sharpeEstimate,
    kellyPct,
    largestWin,
    largestLoss,
    avgHoldMinutes: totalTrades > 0 ? totalHold / totalTrades : 0,
    avgWinHoldMinutes: winners > 0 ? winHold / winners : 0,
    avgLossHoldMinutes: losers > 0 ? lossHold / losers : 0,
    maxConsecutiveWins,
    maxConsecutiveLosses,
    tradingDays,
    winningDays,
    losingDays,
    breakevenDays,
    dayWinRate,
    avgDailyPnl,
    zellaScore,
    zellaBreakdown: {
      winRateScore,
      profitFactorScore,
      avgWinLossScore,
      maxDrawdownScore,
      recoveryScore,
      consistencyScore,
    },
  };
}

export function computeEquitySeries(trades: Trade[]) {
  const daily = computeDailyMap(trades);
  let cum = 0;
  let peak = 0;
  return daily.map((d) => {
    cum += d.netPnl;
    if (cum > peak) peak = cum;
    return {
      date: d.date,
      label: d.date.slice(5),
      dailyPnl: Math.round(d.netPnl * 100) / 100,
      cumulativePnl: Math.round(cum * 100) / 100,
      drawdown: Math.round((cum - peak) * 100) / 100,
      trades: d.trades.length,
    };
  });
}

export function computePlaybookStats(trades: Trade[], playbooks: Playbook[]) {
  return playbooks.map((pb) => {
    const pbTrades = trades.filter((t) => t.playbookId === pb.id);
    const stats = computeStats(pbTrades);
    const curve = computeEquitySeries(pbTrades);
    return { playbook: pb, trades: pbTrades, stats, curve };
  });
}

export function computeAccountBalance(account: Account, allTrades: Trade[]): number {
  const delta = allTrades
    .filter((t) => t.accountId === account.id)
    .reduce((s, t) => s + t.netPnl, 0);
  return Math.round((account.startingBalance + delta) * 100) / 100;
}

export function computeRuleAdherence(trades: Trade[], rules: TradingRule[]) {
  const daily = computeDailyMap(trades);
  return rules.map((rule) => {
    const daysEvaluated = daily.map((d) => {
      let followed = true;
      let reason = '';
      if (rule.metric === 'max_trades_per_day') {
        const limit = rule.threshold ?? 3;
        if (d.trades.length > limit) {
          followed = false;
          reason = `${d.trades.length} trades (limit ${limit})`;
        }
      } else if (rule.metric === 'no_setup_before_hour') {
        const limitHour = rule.threshold ?? 10;
        const bad = d.trades.filter(
          (t) =>
            (!rule.setupFilter || t.playbookId === rule.setupFilter) &&
            getTradeHour(t) < limitHour
        );
        if (bad.length > 0) {
          followed = false;
          reason = `${bad.length} early trade(s)`;
        }
      } else if (rule.metric === 'no_revenge_trade') {
        const bad = d.trades.filter((t) =>
          t.mistakes.some((m) => m.toLowerCase().includes('revenge'))
        );
        if (bad.length > 0) {
          followed = false;
          reason = `${bad.length} revenge trade(s)`;
        }
      } else if (rule.metric === 'stop_after_consecutive_losses') {
        const limit = rule.threshold ?? 2;
        const sorted = [...d.trades].sort((a, b) => a.entryTime.localeCompare(b.entryTime));
        let streak = 0;
        for (let i = 0; i < sorted.length; i++) {
          if (streak >= limit) {
            followed = false;
            reason = `Traded after ${streak} consecutive losses`;
            break;
          }
          if (sorted[i].netPnl < -10) streak++;
          else streak = 0;
        }
      }
      return { date: d.date, followed, reason, netPnl: d.netPnl };
    });

    const followedCount = daysEvaluated.filter((x) => x.followed).length;
    const adherencePct = daysEvaluated.length > 0 ? (followedCount / daysEvaluated.length) * 100 : 100;
    const pnlFollowed = daysEvaluated
      .filter((x) => x.followed)
      .reduce((s, x) => s + x.netPnl, 0);
    const pnlBroken = daysEvaluated
      .filter((x) => !x.followed)
      .reduce((s, x) => s + x.netPnl, 0);

    return {
      rule,
      daysEvaluated,
      followedCount,
      totalDays: daysEvaluated.length,
      adherencePct,
      pnlFollowed,
      pnlBroken,
    };
  });
}

export function exportTradesToCSV(trades: Trade[], playbooks: Playbook[]): string {
  const pbMap = new Map(playbooks.map((p) => [p.id, p.name]));
  const headers = [
    'id',
    'accountId',
    'symbol',
    'assetClass',
    'side',
    'qty',
    'entryPrice',
    'exitPrice',
    'stopLoss',
    'takeProfit',
    'entryTime',
    'exitTime',
    'fees',
    'grossPnl',
    'netPnl',
    'rMultiple',
    'playbook',
    'tags',
    'mistakes',
    'emotion',
    'rating',
    'notes',
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = trades.map((t) =>
    [
      t.id,
      t.accountId,
      t.symbol,
      t.assetClass,
      t.side,
      t.qty,
      t.entryPrice,
      t.exitPrice,
      t.stopLoss,
      t.takeProfit,
      t.entryTime,
      t.exitTime,
      t.fees,
      t.grossPnl,
      t.netPnl,
      t.rMultiple,
      t.playbookId ? pbMap.get(t.playbookId) ?? '' : '',
      t.tags.join(';'),
      t.mistakes.join(';'),
      t.emotion,
      t.rating,
      t.notes,
    ]
      .map(esc)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function parseCSVTrades(csvText: string, defaultAccountId: string): Trade[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const get = (row: string[], keys: string[]) => {
    for (const k of keys) {
      const idx = headers.indexOf(k);
      if (idx >= 0 && row[idx] !== undefined && row[idx] !== '') return row[idx];
    }
    return '';
  };

  const out: Trade[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitRow(lines[i]);
    const symbol = (get(row, ['symbol', 'ticker', 'instrument', 'contract']) || 'SPY').toUpperCase();
    const rawSide = get(row, ['side', 'direction', 'action', 'type']).toUpperCase();
    const side = rawSide.includes('SHORT') || rawSide.includes('SELL') ? 'SHORT' : 'LONG';
    const qty = Math.max(0.01, Number(get(row, ['qty', 'quantity', 'size', 'shares', 'lots'])) || 100);
    const entryPrice = Number(get(row, ['entryprice', 'entry', 'openprice', 'avgentry'])) || 100;
    const exitPrice = Number(get(row, ['exitprice', 'exit', 'closeprice', 'avgexit'])) || entryPrice;
    const fees = Number(get(row, ['fees', 'commission', 'commissions'])) || 2.5;
    const rawNet = get(row, ['netpnl', 'pnl', 'profit', 'realizedpnl']);
    const grossPnl = rawNet
      ? Number(rawNet) + fees
      : (side === 'LONG' ? exitPrice - entryPrice : entryPrice - exitPrice) * qty;
    const netPnl = rawNet ? Number(rawNet) : grossPnl - fees;
    const riskAmount = Math.max(100, Math.abs(Number(get(row, ['risk', 'riskamount'])) || Math.max(250, Math.abs(netPnl) * 0.6)));
    const entryTimeRaw = get(row, ['entrytime', 'date', 'opendate', 'opentime']);
    const entryTime = entryTimeRaw && !isNaN(Date.parse(entryTimeRaw))
      ? new Date(entryTimeRaw).toISOString()
      : new Date().toISOString();
    const exitTimeRaw = get(row, ['exittime', 'closedate', 'closetime']);
    const exitTime = exitTimeRaw && !isNaN(Date.parse(exitTimeRaw))
      ? new Date(exitTimeRaw).toISOString()
      : new Date(new Date(entryTime).getTime() + 25 * 60000).toISOString();

    out.push({
      id: `imp-${Date.now()}-${i}`,
      accountId: defaultAccountId,
      symbol,
      assetClass: 'stocks',
      side,
      qty,
      entryPrice,
      exitPrice,
      stopLoss: side === 'LONG' ? entryPrice * 0.992 : entryPrice * 1.008,
      takeProfit: side === 'LONG' ? entryPrice * 1.02 : entryPrice * 0.98,
      entryTime,
      exitTime,
      fees,
      grossPnl: Math.round(grossPnl * 100) / 100,
      netPnl: Math.round(netPnl * 100) / 100,
      riskAmount: Math.round(riskAmount * 100) / 100,
      rMultiple: Math.round((netPnl / riskAmount) * 100) / 100,
      mae: Math.round((netPnl >= 0 ? riskAmount * 0.3 : Math.abs(netPnl) * 1.15) * 100) / 100,
      mfe: Math.round((netPnl >= 0 ? Math.abs(netPnl) * 1.25 : riskAmount * 0.4) * 100) / 100,
      playbookId: null,
      tags: ['CSV Imported'],
      mistakes: [],
      emotion: 'Focused',
      rating: netPnl >= 0 ? 4 : 3,
      notes: get(row, ['notes', 'comment', 'description']) || `Imported via CSV (${symbol})`,
    });
  }
  return out;
}
