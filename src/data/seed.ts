import {
  Account,
  AgentLogEntry,
  AISettings,
  DayJournalEntry,
  NotebookNote,
  Playbook,
  Trade,
  TradingRule,
  ZellaAgent,
} from '../types';

// Deterministic PRNG for repeatable realistic seed trades
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const BROKER_CATALOG = [
  { name: 'Dhan (DhanHQ v2)', category: 'Indian Stocks, F&O & MCX', mode: 'Live API Proxy', status: 'Supported' },
  { name: 'Interactive Brokers', category: 'Stocks & Options', mode: 'Auto-Sync', status: 'Supported' },
  { name: 'Tradovate', category: 'Futures', mode: 'Auto-Sync', status: 'Supported' },
  { name: 'TopStepX', category: 'Prop Firm', mode: 'Prop Firm Sync', status: 'Supported' },
  { name: 'NinjaTrader', category: 'Futures', mode: 'Auto-Sync', status: 'Supported' },
  { name: 'MetaTrader 5', category: 'Forex & CFDs', mode: 'API / CSV', status: 'Supported' },
  { name: 'MetaTrader 4', category: 'Forex & CFDs', mode: 'API / CSV', status: 'Supported' },
  { name: 'FTMO', category: 'Prop Firm', mode: 'Prop Firm Sync', status: 'Supported' },
  { name: 'Apex Trader Funding', category: 'Prop Firm', mode: 'Prop Firm Sync', status: 'Supported' },
  { name: 'Charles Schwab / thinkorswim', category: 'Stocks & Options', mode: 'Auto-Sync', status: 'Supported' },
  { name: 'Webull', category: 'Stocks & Options', mode: 'CSV / Sync', status: 'Supported' },
  { name: 'Robinhood', category: 'Stocks & Options', mode: 'CSV / Sync', status: 'Supported' },
  { name: 'TradeStation', category: 'Stocks & Futures', mode: 'Auto-Sync', status: 'Supported' },
  { name: 'Bybit', category: 'Crypto', mode: 'API Sync', status: 'Supported' },
  { name: 'Coinbase', category: 'Crypto', mode: 'API Sync', status: 'Supported' },
  { name: 'Rithmic', category: 'Futures', mode: 'Auto-Sync', status: 'Supported' },
  { name: 'cTrader', category: 'Forex', mode: 'API Sync', status: 'Supported' },
];

export const INITIAL_ACCOUNTS: Account[] = [
  {
    id: 'acc-main',
    name: 'Main Equities & Options',
    broker: 'Interactive Brokers',
    type: 'Live',
    currency: 'USD',
    startingBalance: 100000,
    currentBalance: 100000,
    color: '#6d3df5',
    lastSynced: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  },
  {
    id: 'acc-topstep',
    name: 'TopStep 50K Combine',
    broker: 'TopStepX',
    type: 'Prop Evaluation',
    currency: 'USD',
    startingBalance: 50000,
    currentBalance: 50000,
    color: '#277dff',
    lastSynced: new Date(Date.now() - 14 * 60 * 1000).toISOString(),
    propRules: {
      firm: 'TopStep',
      profitTarget: 3000,
      maxDailyLoss: 1000,
      maxTrailingDrawdown: 2000,
      minTradingDays: 5,
      consistencyCapPct: 50,
    },
  },
  {
    id: 'acc-ftmo',
    name: 'FTMO 100K Funded',
    broker: 'MetaTrader 5',
    type: 'Funded Prop',
    currency: 'USD',
    startingBalance: 100000,
    currentBalance: 100000,
    color: '#d700be',
    lastSynced: new Date(Date.now() - 48 * 60 * 1000).toISOString(),
    propRules: {
      firm: 'FTMO',
      profitTarget: 10000,
      maxDailyLoss: 5000,
      maxTrailingDrawdown: 10000,
      minTradingDays: 4,
      consistencyCapPct: 40,
    },
  },
];

export const INITIAL_PLAYBOOKS: Playbook[] = [
  {
    id: 'pb-orb',
    name: 'Opening Range Breakout (ORB-15)',
    description: 'High-volume breakout above or below the first 15-minute cash session range with VWAP alignment.',
    marketCondition: 'Trending Open / High RVOL (>1.5x)',
    timeframe: '1m / 5m',
    color: '#6d3df5',
    createdAt: '2026-09-01T09:00:00Z',
    rules: [
      { id: 'r1', text: 'Pre-mark 9:30–9:45 ET high/low and prior day high/low', category: 'Confirmation' },
      { id: 'r2', text: 'Wait for 5m candle close outside the opening range with volume surge', category: 'Entry' },
      { id: 'r3', text: 'Stop placed at mid-range or opposite side of breakout candle (max 1R)', category: 'Risk' },
      { id: 'r4', text: 'Scale 50% at 2R, trail remainder along 9 EMA', category: 'Exit' },
    ],
  },
  {
    id: 'pb-vwap-bounce',
    name: 'VWAP Bounce / Reclaim',
    description: 'Continuation entry on first controlled pullback into session VWAP during an established intraday trend.',
    marketCondition: 'Clean Trend Day / Above or Below VWAP',
    timeframe: '2m / 5m',
    color: '#16a34a',
    createdAt: '2026-09-10T09:00:00Z',
    rules: [
      { id: 'r5', text: 'Price made higher high (long) or lower low (short) away from VWAP', category: 'Confirmation' },
      { id: 'r6', text: 'Low-volume pullback into VWAP + 21 EMA confluence', category: 'Entry' },
      { id: 'r7', text: 'Hard stop 1 ATR beyond VWAP — no widening', category: 'Risk' },
      { id: 'r8', text: 'Target prior HOD/LOD or 2.5R minimum', category: 'Exit' },
    ],
  },
  {
    id: 'pb-break-retest',
    name: 'Break & Retest',
    description: 'Structure break of a key daily or pre-market level followed by a clean flip retest and rejection wick.',
    marketCondition: 'Catalyst / Clean Key Level',
    timeframe: '5m / 15m',
    color: '#277dff',
    createdAt: '2026-09-18T09:00:00Z',
    rules: [
      { id: 'r9', text: 'Mark major pre-market or weekly swing levels before open', category: 'Confirmation' },
      { id: 'r10', text: 'Confirm displacement break before looking for retest', category: 'Entry' },
      { id: 'r11', text: 'Enter on rejection wick close in trend direction', category: 'Entry' },
      { id: 'r12', text: 'Risk capped at 0.75%–1.0% of account equity', category: 'Risk' },
    ],
  },
  {
    id: 'pb-gap-fill',
    name: 'Gap Fill Reversal',
    description: 'Overnight gap exhaustion play targeting the prior day close after failed breakout at session highs/lows.',
    marketCondition: 'Exhausted Overnight Gap (0.6%–1.8%)',
    timeframe: '5m',
    color: '#f59e0b',
    createdAt: '2026-10-02T09:00:00Z',
    rules: [
      { id: 'r13', text: 'Avoid earnings or FOMC macro-driven gaps', category: 'Confirmation' },
      { id: 'r14', text: 'Look for failed push & bearish/bullish engulfing back inside range', category: 'Entry' },
      { id: 'r15', text: 'Take 75% at 50% gap fill, runner to prior close', category: 'Exit' },
    ],
  },
  {
    id: 'pb-vwap-fade',
    name: 'VWAP Fade (Mean Reversion)',
    description: 'Counter-trend fade of extended pushes away from VWAP. Historically leaks expectancy before 10:00 ET.',
    marketCondition: 'Range-Bound / Choppy Midday',
    timeframe: '1m / 3m',
    color: '#dc2626',
    createdAt: '2026-10-12T09:00:00Z',
    rules: [
      { id: 'r16', text: 'Only trade AFTER 10:00 ET once initial drive exhausts', category: 'Confirmation' },
      { id: 'r17', text: 'Require >= 2.2 std dev extension + declining delta', category: 'Entry' },
      { id: 'r18', text: 'Tight stop above exhaustion wick; never average down', category: 'Risk' },
    ],
  },
];

function getRecentTradingDates(count: number): string[] {
  const dates: string[] = [];
  const d = new Date('2026-12-30T12:00:00Z');
  while (dates.length < count) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(d.toISOString().slice(0, 10));
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return dates.reverse();
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function generateSeedTrades(): Trade[] {
  const rand = mulberry32(20261231);
  const tradingDays = getRecentTradingDates(40);
  const trades: Trade[] = [];

  const stockSpecs = [
    { symbol: 'NVDA', base: 142, tick: 0.25, assetClass: 'stocks' as const, mult: 1 },
    { symbol: 'SPY', base: 592, tick: 0.1, assetClass: 'stocks' as const, mult: 1 },
    { symbol: 'AAPL', base: 234, tick: 0.15, assetClass: 'stocks' as const, mult: 1 },
    { symbol: 'TSLA', base: 382, tick: 0.6, assetClass: 'stocks' as const, mult: 1 },
    { symbol: 'META', base: 608, tick: 0.5, assetClass: 'stocks' as const, mult: 1 },
    { symbol: 'QQQ', base: 516, tick: 0.15, assetClass: 'stocks' as const, mult: 1 },
    { symbol: 'AMD', base: 158, tick: 0.3, assetClass: 'stocks' as const, mult: 1 },
  ];

  const optionSpecs = [
    { symbol: 'SPY 595C', base: 2.8, tick: 0.12, assetClass: 'options' as const, mult: 100 },
    { symbol: 'QQQ 515P', base: 3.1, tick: 0.14, assetClass: 'options' as const, mult: 100 },
    { symbol: 'NVDA 145C', base: 4.2, tick: 0.18, assetClass: 'options' as const, mult: 100 },
  ];

  const futuresSpecs = [
    { symbol: 'ES', base: 5980, tick: 0.25, assetClass: 'futures' as const, mult: 50 },
    { symbol: 'NQ', base: 21450, tick: 0.25, assetClass: 'futures' as const, mult: 20 },
    { symbol: 'MES', base: 5980, tick: 0.25, assetClass: 'futures' as const, mult: 5 },
    { symbol: 'MNQ', base: 21450, tick: 0.25, assetClass: 'futures' as const, mult: 2 },
  ];

  const forexSpecs = [
    { symbol: 'EURUSD', base: 1.0842, tick: 0.0001, assetClass: 'forex' as const, mult: 100000 },
    { symbol: 'GBPUSD', base: 1.2715, tick: 0.0001, assetClass: 'forex' as const, mult: 100000 },
    { symbol: 'XAUUSD', base: 2665, tick: 0.1, assetClass: 'forex' as const, mult: 100 },
  ];

  let counter = 1;

  for (let di = 0; di < tradingDays.length; di++) {
    const dateStr = tradingDays[di];
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay(); // 1 Mon .. 5 Fri
    const numTrades = 2 + Math.floor(rand() * 3); // 2-4 trades/day
    let prevWasLoss = false;
    let prevWasBigWin = false;

    for (let ti = 0; ti < numTrades; ti++) {
      // Pick account
      const acctRoll = rand();
      let accountId = 'acc-main';
      if (acctRoll > 0.68 && acctRoll <= 0.88) accountId = 'acc-topstep';
      else if (acctRoll > 0.88) accountId = 'acc-ftmo';

      // Pick spec matching account
      let spec;
      if (accountId === 'acc-topstep') {
        spec = futuresSpecs[Math.floor(rand() * futuresSpecs.length)];
      } else if (accountId === 'acc-ftmo') {
        spec = forexSpecs[Math.floor(rand() * forexSpecs.length)];
      } else {
        spec =
          rand() < 0.72
            ? stockSpecs[Math.floor(rand() * stockSpecs.length)]
            : optionSpecs[Math.floor(rand() * optionSpecs.length)];
      }

      // Entry time (ET-ish) — cluster around 9:35-15:15
      const slotMinutes = [
        575 + Math.floor(rand() * 25), // 9:35 - 10:00
        600 + Math.floor(rand() * 75), // 10:00 - 11:15
        690 + Math.floor(rand() * 90), // 11:30 - 13:00
        810 + Math.floor(rand() * 95), // 13:30 - 15:05
      ];
      const baseMin = slotMinutes[Math.min(ti, slotMinutes.length - 1)];
      const entryHour = Math.floor(baseMin / 60);
      const entryMin = baseMin % 60;
      const holdMin = 6 + Math.floor(rand() * 68);
      const exitTotalMin = baseMin + holdMin;
      const exitHour = Math.min(15, Math.floor(exitTotalMin / 60));
      const exitMin = exitHour === 15 ? Math.min(55, exitTotalMin % 60) : exitTotalMin % 60;

      const pad = (n: number) => String(n).padStart(2, '0');
      const entryTime = `${dateStr}T${pad(entryHour)}:${pad(entryMin)}:00Z`;
      const exitTime = `${dateStr}T${pad(exitHour)}:${pad(exitMin)}:00Z`;

      // Choose playbook — intentionally leak VWAP Fade before 10:00 and Friday afternoons
      let playbookId: string;
      const pRoll = rand();
      if (entryHour === 9 && pRoll < 0.36) playbookId = 'pb-vwap-fade';
      else if (pRoll < 0.34) playbookId = 'pb-orb';
      else if (pRoll < 0.62) playbookId = 'pb-vwap-bounce';
      else if (pRoll < 0.80) playbookId = 'pb-break-retest';
      else if (pRoll < 0.91) playbookId = 'pb-gap-fill';
      else playbookId = 'pb-vwap-fade';

      // Win probability shaped by real, discoverable trading patterns!
      let winProb = 0.56;
      if (playbookId === 'pb-orb') winProb = 0.66;
      else if (playbookId === 'pb-vwap-bounce') winProb = 0.63;
      else if (playbookId === 'pb-break-retest') winProb = 0.57;
      else if (playbookId === 'pb-gap-fill') winProb = 0.58;
      else if (playbookId === 'pb-vwap-fade') winProb = entryHour === 9 ? 0.25 : 0.48;

      if (dow === 5 && entryHour >= 13) winProb -= 0.22; // Friday afternoon bleed
      if (prevWasLoss && rand() < 0.45) winProb -= 0.22; // occasional revenge tendency
      if (prevWasBigWin && rand() < 0.35) winProb -= 0.14; // overconfidence sizing

      const isRevenge = prevWasLoss && rand() < 0.34 && ti >= 1;
      const isOversized = (prevWasBigWin && rand() < 0.45) || (isRevenge && rand() < 0.5);

      // Risk sizing
      let riskAmount =
        accountId === 'acc-topstep' ? 280 : accountId === 'acc-ftmo' ? 520 : 480;
      riskAmount = riskAmount * (0.85 + rand() * 0.3);
      if (isOversized) riskAmount *= 1.55 + rand() * 0.35;
      riskAmount = round2(riskAmount);

      const roll = rand();
      let rMultiple: number;
      if (roll < 0.06) {
        // breakeven
        rMultiple = round2((rand() - 0.5) * 0.18);
      } else if (roll < winProb) {
        // win
        const strength =
          playbookId === 'pb-orb' || playbookId === 'pb-vwap-bounce' ? 1.1 : 0.85;
        rMultiple = round2(0.75 + rand() * 2.2 * strength);
      } else {
        // loss
        const penalty = isRevenge || playbookId === 'pb-vwap-fade' ? 1.25 : 1.0;
        rMultiple = -round2((0.65 + rand() * 0.55) * penalty);
      }

      const grossPnl = round2(riskAmount * rMultiple);
      const fees =
        spec.assetClass === 'futures'
          ? round2(4.2 * (1 + Math.floor(rand() * 2)))
          : spec.assetClass === 'forex'
          ? round2(7 + rand() * 6)
          : spec.assetClass === 'options'
          ? round2(6.5 + rand() * 8)
          : round2(2.4 + rand() * 4.5);
      const netPnl = round2(grossPnl - fees);

      const side = rand() < 0.58 ? 'LONG' : 'SHORT';
      const drift = (rand() - 0.5) * 0.04;
      const entryPrice = round2(spec.base * (1 + drift));
      const qty =
        spec.assetClass === 'stocks'
          ? Math.max(10, Math.round(riskAmount / Math.max(0.5, entryPrice * 0.008)))
          : spec.assetClass === 'options'
          ? Math.max(1, Math.round(riskAmount / 120))
          : spec.assetClass === 'futures'
          ? spec.symbol.startsWith('M')
            ? Math.max(1, Math.round(riskAmount / 95))
            : Math.max(1, Math.round(riskAmount / 240))
          : round2(Math.max(0.2, riskAmount / 450));

      const riskPerUnit =
        spec.assetClass === 'forex'
          ? riskAmount / (qty * 100000)
          : riskAmount / (qty * spec.mult);
      const stopLoss = round2(
        side === 'LONG' ? entryPrice - riskPerUnit : entryPrice + riskPerUnit
      );
      const takeProfit = round2(
        side === 'LONG' ? entryPrice + riskPerUnit * 2.5 : entryPrice - riskPerUnit * 2.5
      );
      const priceMove =
        spec.assetClass === 'forex'
          ? grossPnl / (qty * 100000)
          : grossPnl / (qty * spec.mult);
      const exitPrice = round2(side === 'LONG' ? entryPrice + priceMove : entryPrice - priceMove);

      const mae = round2(
        netPnl >= 0
          ? riskAmount * (0.12 + rand() * 0.42)
          : Math.abs(grossPnl) * (1.05 + rand() * 0.35)
      );
      const mfe = round2(
        netPnl >= 0
          ? Math.abs(grossPnl) * (1.12 + rand() * 0.58)
          : riskAmount * (0.15 + rand() * 0.85)
      );

      // Tags & Mistakes
      const tags: string[] = [];
      const mistakes: string[] = [];
      if (entryHour === 9) tags.push('Morning Session');
      else if (entryHour >= 13) tags.push('Power Hour');
      else tags.push('Midday');

      if (playbookId === 'pb-orb' && rMultiple > 1.2) tags.push('A+ Setup');
      if (playbookId === 'pb-vwap-bounce' && rMultiple > 0.9) tags.push('Clean Trend');
      if (rMultiple >= 2.0) tags.push('Home Run');
      if (isOversized) tags.push('Oversized');

      let emotion: Trade['emotion'] = 'Focused';
      let rating: Trade['rating'] = netPnl >= 0 ? 4 : 3;

      if (isRevenge) {
        mistakes.push('Revenge Trade');
        emotion = 'Frustrated';
        rating = 1;
      } else if (isOversized && netPnl < 0) {
        mistakes.push('Oversizing');
        emotion = 'Overconfident';
        rating = 2;
      } else if (playbookId === 'pb-vwap-fade' && entryHour === 9 && netPnl < 0) {
        mistakes.push('Early Entry');
        emotion = 'FOMO';
        rating = 2;
      } else if (netPnl < 0 && rand() < 0.32) {
        mistakes.push('Chased Entry');
        emotion = 'FOMO';
        rating = 2;
      } else if (netPnl > 0 && mfe > grossPnl * 1.55 && rand() < 0.35) {
        mistakes.push('Exited Early');
        emotion = 'Hesitant';
        rating = 3;
      } else if (netPnl > 0) {
        emotion = rand() < 0.55 ? 'Calm' : 'Confident';
        rating = rMultiple > 1.5 ? 5 : 4;
      }

      const notesPoolWin = [
        `Executed cleanly according to plan. ${spec.symbol} held VWAP support and expanded on rising volume.`,
        `Patient entry on the retest, scaled half at 2R and trailed runner cleanly into target.`,
        `High-conviction A+ alignment with broader market bias. Kept risk disciplined.`,
      ];
      const notesPoolLoss = [
        `Entered slightly ahead of confirmation on ${spec.symbol}. Stopped out cleanly at predefined invalidation.`,
        `Momentum stalled immediately after entry. Should have waited for a 5m close outside the range.`,
        isRevenge
          ? `Re-entered right after prior loss trying to make it back. Clear violation of cool-down rule.`
          : isOversized
          ? `Sized up after the earlier green trade without A+ confluence. Need to keep size flat.`
          : `Choppy tape rejected the setup. Logged for review in Session Review.`,
      ];

      trades.push({
        id: `tr-${String(counter++).padStart(4, '0')}`,
        accountId,
        symbol: spec.symbol,
        assetClass: spec.assetClass,
        side,
        qty,
        entryPrice: Math.max(0.05, entryPrice),
        exitPrice: Math.max(0.05, exitPrice),
        stopLoss: Math.max(0.01, stopLoss),
        takeProfit: Math.max(0.01, takeProfit),
        entryTime,
        exitTime,
        fees,
        grossPnl,
        netPnl,
        riskAmount,
        rMultiple: round2(netPnl / riskAmount),
        mae,
        mfe,
        playbookId,
        tags,
        mistakes,
        emotion,
        rating,
        notes:
          netPnl >= 0
            ? notesPoolWin[Math.floor(rand() * notesPoolWin.length)]
            : notesPoolLoss[Math.floor(rand() * notesPoolLoss.length)],
        autoTagged: rand() < 0.45,
        multiplier: spec.mult,
      });

      prevWasLoss = netPnl < -150;
      prevWasBigWin = netPnl > 700;
    }
  }

  return trades.sort((a, b) => b.entryTime.localeCompare(a.entryTime));
}

export const INITIAL_JOURNAL_ENTRIES: Record<string, DayJournalEntry> = {
  '2026-12-30': {
    date: '2026-12-30',
    preMarketBias: 'Bullish',
    preMarketNotes: 'SPY holding above prior day value area high ($590). Looking for clean ORB-15 breakouts in NVDA/QQQ and avoiding early VWAP fades.',
    keyLevels: 'SPY 590.20 / 594.80 · QQQ 514.50 / 518.90 · ES 5972 / 5998',
    postSessionNotes: 'Stayed patient off the open. Best executions came when waiting for the 5m candle close. Minor slip late afternoon.',
    planAdherenceScore: 86,
    mood: 'Locked In',
    aiSentimentBrief:
      'SPY bullish above $590.20 with expanding overnight volume. High-probability zone: first 45 min after open on ORB-15 and VWAP Bounce setups. Avoid counter-trend fades before 10:00 ET.',
    tomorrowFocus: 'Cap session at 3 trades and honor the 10:00 ET cool-off before considering any mean-reversion entry.',
  },
  '2026-12-29': {
    date: '2026-12-29',
    preMarketBias: 'Neutral',
    preMarketNotes: 'Mixed overnight futures ahead of macro print. Keep size at 0.75R until direction confirms.',
    keyLevels: 'SPY 587.00 / 592.10 · NVDA 139.50 / 144.20',
    postSessionNotes: 'Took one unnecessary early fade before 10 AM. Recovered nicely on the VWAP reclaim.',
    planAdherenceScore: 74,
    mood: 'Balanced',
  },
};

export const INITIAL_NOTES: NotebookNote[] = [
  {
    id: 'note-1',
    title: 'Weekly Review — What Actually Printed Money',
    folder: 'Weekly Recaps',
    tags: ['review', 'edge', 'orb-15'],
    updatedAt: '2026-12-30T16:30:00Z',
    aiGenerated: true,
    content: `## Key Takeaways\n\n- **Top setups:** Opening Range Breakout (ORB-15) and VWAP Bounce drove the vast majority of net profit with disciplined 2R+ runners.\n- **Primary leak:** VWAP Fade trades entered before 10:00 ET showed sharply negative expectancy.\n- **Behavioral trigger:** Sizing up immediately after a >$700 win correlated with lower win rate and bigger drawdowns.\n\n## Action Items for Next Week\n1. Hard rule: **Zero VWAP Fade entries before 10:00 ET**.\n2. Keep risk flat at 1R even after green days.\n3. Run post-session AI review before closing charts.`,
  },
  {
    id: 'note-2',
    title: 'Pre-Market Checklist (Cash Open)',
    folder: 'Pre-Market Plans',
    tags: ['routine', 'checklist'],
    updatedAt: '2026-12-28T13:15:00Z',
    content: `## 8:30 AM — Macro & Levels\n- Check economic calendar (CPI, FOMC, Jobless Claims, Powell)\n- Mark PDH / PDL / PMH / PML on SPY, QQQ, ES, NQ\n\n## 9:15 AM — Game Plan\n- Pick max 2 watchlist tickers with RVOL > 1.5x\n- Write invalidation levels before the bell\n- Confirm max daily loss limit ($1,000 prop / 2R live)`,
  },
  {
    id: 'note-3',
    title: 'ORB-15 Playbook Refinement Notes',
    folder: 'Strategy Research',
    tags: ['orb-15', 'backtest'],
    updatedAt: '2026-12-22T18:00:00Z',
    content: `Comparing 1m vs 5m candle close confirmations on ORB-15:\n\n- **5m close** cuts false breakouts by ~30% and improves profit factor significantly.\n- Best results occur when opening range width is moderate (not overly extended > 1.2% overnight gap).\n- Trail stop under the prior 5m higher low after hitting 1.5R.`,
  },
];

export const INITIAL_RULES: TradingRule[] = [
  {
    id: 'rule-max-trades',
    title: 'Max 3 trades per day',
    description: 'Prevent overtrading and fatigue-driven clicks.',
    metric: 'max_trades_per_day',
    threshold: 3,
    active: true,
    createdAt: '2026-11-01T09:00:00Z',
    source: 'user',
  },
  {
    id: 'rule-no-fade-early',
    title: 'No VWAP Fade before 10:00 ET',
    description: 'Mean reversion fades during the opening drive are your biggest leak.',
    metric: 'no_setup_before_hour',
    threshold: 10,
    setupFilter: 'pb-vwap-fade',
    active: true,
    createdAt: '2026-11-15T09:00:00Z',
    source: 'zella-ai',
  },
  {
    id: 'rule-no-revenge',
    title: 'Zero revenge trades',
    description: 'No immediate re-entries flagged as revenge trades after a loss.',
    metric: 'no_revenge_trade',
    active: true,
    createdAt: '2026-11-20T09:00:00Z',
    source: 'zella-ai',
  },
  {
    id: 'rule-stop-losses',
    title: 'Stop after 2 consecutive losses',
    description: 'Protect mental capital and prop drawdown limits.',
    metric: 'stop_after_consecutive_losses',
    threshold: 2,
    active: true,
    createdAt: '2026-12-01T09:00:00Z',
    source: 'user',
  },
];

export const INITIAL_AGENTS: ZellaAgent[] = [
  {
    id: 'ag-sa01',
    code: 'SA-01',
    name: 'Sentiment Agent',
    role: 'Sentiment',
    category: 'PRE-MARKET',
    description: 'Scans your most traded tickers before the bell, summarizes session bias, key levels, and volatility watchpoints.',
    instruction: 'Auto-detect top traded symbols, evaluate recent momentum/win rate by regime, and output a crisp pre-market briefing.',
    trigger: 'Daily at 8:30 AM ET (Start My Day)',
    action: 'Write Market Sentiment Brief into Day View',
    active: true,
    lastRun: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    runsCount: 28,
    accentColor: '#277dff',
  },
  {
    id: 'ag-at02',
    code: 'AT-02',
    name: 'Auto-Tagging Agent',
    role: 'Auto-Tagger',
    category: 'AUTOMATION',
    description: 'Every trade tagged automatically with setup context, behavioral flags, and execution quality labels.',
    instruction: 'Tag trades with MAE > 1.1x risk as "High Heat", Friday after 13:00 ET losses as "Friday Fatigue", oversized losses after a win as "Overconfident", and >2R wins as "A+ Execution".',
    trigger: 'On every trade import or manual run',
    action: 'Apply tags & mistakes directly to matching trades',
    active: true,
    lastRun: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    runsCount: 64,
    accentColor: '#6d3df5',
  },
  {
    id: 'ag-sr03',
    code: 'SR-03',
    name: 'Session Review Agent',
    role: 'Session Review',
    category: 'REVIEW',
    description: 'Scores plan adherence, flags broken rules with timestamps, and feeds tomorrow’s focus note automatically.',
    instruction: 'Compare today’s trades against active Progress Tracker rules and calculate exact dollar cost of mistakes.',
    trigger: 'After final trade closes (4:15 PM ET)',
    action: 'Generate AI Session Review & tomorrow focus',
    active: true,
    lastRun: new Date(Date.now() - 16 * 3600 * 1000).toISOString(),
    runsCount: 31,
    accentColor: '#16a34a',
  },
  {
    id: 'ag-bt04',
    code: 'BT-04',
    name: 'Backtesting Agent',
    role: 'Backtester',
    category: 'RESEARCH',
    description: 'Describe any strategy in plain English — parses rules, runs historical simulation, and suggests stop/target tweaks.',
    instruction: 'Parse entry time, stop/target ratio, ticker, and day-of-week filters from plain English and evaluate profit factor.',
    trigger: 'On demand in Trade Replay & Backtesting Lab',
    action: 'Run simulation & propose risk-reward optimization',
    active: true,
    runsCount: 12,
    accentColor: '#f59e0b',
  },
  {
    id: 'ag-ca05',
    code: 'CA-05',
    name: 'Custom Risk Guard Agent',
    role: 'Custom',
    category: 'YOUR RULES',
    description: 'Watches for consecutive losses or oversized trades exceeding 1.35x baseline risk and alerts you immediately.',
    instruction: 'Flag any trade with risk > 1.35x median risk or executed within 10 minutes after a losing trade.',
    trigger: 'Every new trade logged',
    action: 'Label "Risk Alert" & log warning event',
    active: true,
    lastRun: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    runsCount: 19,
    accentColor: '#d700be',
  },
];

export const INITIAL_AGENT_LOGS: AgentLogEntry[] = [
  {
    id: 'log-1',
    agentId: 'ag-at02',
    agentCode: 'AT-02',
    timestamp: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    summary: 'Scanned recent trades and applied "High Heat" / "A+ Execution" tags cleanly.',
    affectedCount: 14,
    kind: 'tag',
  },
  {
    id: 'log-2',
    agentId: 'ag-ca05',
    agentCode: 'CA-05',
    timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    summary: 'Detected oversized risk pattern following >$700 winning trades.',
    affectedCount: 6,
    kind: 'alert',
  },
  {
    id: 'log-3',
    agentId: 'ag-sa01',
    agentCode: 'SA-01',
    timestamp: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    summary: 'Generated pre-market briefing for SPY, NVDA, QQQ, and ES.',
    kind: 'info',
  },
];

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'local',
  apiKey: '',
  model: 'gemini-2.5-flash',
  baseUrl: 'https://api.openai.com/v1',
  allowWriteTools: true,
  autoRunTaggerOnImport: true,
};
