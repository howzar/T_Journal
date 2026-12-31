export type AssetClass = 'stocks' | 'options' | 'futures' | 'forex' | 'crypto';
export type TradeSide = 'LONG' | 'SHORT';
export type TradeStatus = 'WIN' | 'LOSS' | 'BE';
export type DateRangeKey = '7D' | '30D' | '90D' | 'YTD' | 'ALL';

export type NavRoute =
  | 'dashboard'
  | 'day-view'
  | 'trades'
  | 'notebook'
  | 'reports'
  | 'playbooks'
  | 'replay'
  | 'progress'
  | 'zella-ai'
  | 'integrations'
  | 'spaces';

export interface Account {
  id: string;
  name: string;
  broker: string;
  type: 'Live' | 'Prop Evaluation' | 'Funded Prop' | 'Paper';
  currency: 'USD';
  startingBalance: number;
  currentBalance: number;
  color: string;
  lastSynced: string;
  propRules?: {
    firm: string;
    profitTarget: number;
    maxDailyLoss: number;
    maxTrailingDrawdown: number;
    minTradingDays: number;
    consistencyCapPct: number;
  };
}

export interface Trade {
  id: string;
  accountId: string;
  symbol: string;
  assetClass: AssetClass;
  side: TradeSide;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  entryTime: string; // ISO string
  exitTime: string; // ISO string
  fees: number;
  grossPnl: number;
  netPnl: number;
  riskAmount: number;
  rMultiple: number;
  mae: number; // max adverse excursion in $ (positive magnitude)
  mfe: number; // max favorable excursion in $ (positive magnitude)
  playbookId: string | null;
  tags: string[];
  mistakes: string[];
  emotion: 'Calm' | 'Focused' | 'Confident' | 'FOMO' | 'Frustrated' | 'Hesitant' | 'Overconfident';
  rating: 1 | 2 | 3 | 4 | 5;
  notes: string;
  autoTagged?: boolean;
  multiplier?: number; // contract/option multiplier
}

export interface PlaybookRule {
  id: string;
  text: string;
  category: 'Entry' | 'Exit' | 'Risk' | 'Confirmation';
}

export interface Playbook {
  id: string;
  name: string;
  description: string;
  marketCondition: string;
  timeframe: string;
  color: string;
  rules: PlaybookRule[];
  createdAt: string;
}

export interface DayJournalEntry {
  date: string; // YYYY-MM-DD
  preMarketBias: 'Bullish' | 'Bearish' | 'Neutral' | 'Choppy';
  preMarketNotes: string;
  keyLevels: string;
  postSessionNotes: string;
  planAdherenceScore: number; // 0-100
  mood: 'Locked In' | 'Balanced' | 'Stressed' | 'Tilted' | 'Tired';
  aiSentimentBrief?: string;
  aiSessionReview?: string;
  tomorrowFocus?: string;
}

export interface NotebookNote {
  id: string;
  title: string;
  folder: 'Pre-Market Plans' | 'Session Reviews' | 'Weekly Recaps' | 'Strategy Research' | 'Trade Notes';
  content: string;
  tags: string[];
  linkedDate?: string;
  linkedTradeId?: string;
  updatedAt: string;
  aiGenerated?: boolean;
}

export interface TradingRule {
  id: string;
  title: string;
  description: string;
  metric:
    | 'max_trades_per_day'
    | 'max_risk_pct'
    | 'no_setup_before_hour'
    | 'stop_after_consecutive_losses'
    | 'no_revenge_trade'
    | 'manual';
  threshold?: number;
  setupFilter?: string;
  active: boolean;
  createdAt: string;
  source?: 'user' | 'zella-ai';
}

export interface ZellaAgent {
  id: string;
  code: string;
  name: string;
  role: 'Sentiment' | 'Auto-Tagger' | 'Session Review' | 'Backtester' | 'Custom';
  category: 'PRE-MARKET' | 'AUTOMATION' | 'REVIEW' | 'RESEARCH' | 'YOUR RULES';
  description: string;
  instruction: string;
  trigger: string;
  action: string;
  active: boolean;
  lastRun?: string;
  runsCount: number;
  accentColor: string;
}

export interface AgentLogEntry {
  id: string;
  agentId: string;
  agentCode: string;
  timestamp: string;
  summary: string;
  affectedCount?: number;
  kind: 'info' | 'tag' | 'alert' | 'rule' | 'review';
}

export interface ToolCallBadge {
  tool: string;
  detail: string;
  status: 'ok' | 'mutated';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  toolCalls?: ToolCallBadge[];
  providerLabel?: string;
  suggestedActions?: { label: string; prompt: string }[];
}

export type AIProviderType = 'local' | 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface AISettings {
  provider: AIProviderType;
  apiKey: string;
  model: string;
  baseUrl: string;
  allowWriteTools: boolean;
  autoRunTaggerOnImport: boolean;
}

export interface ZellaStats {
  totalTrades: number;
  winners: number;
  losers: number;
  breakeven: number;
  winRate: number;
  netPnl: number;
  grossPnl: number;
  totalFees: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  avgWinLossRatio: number;
  expectancy: number;
  avgR: number;
  totalR: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  recoveryFactor: number;
  sharpeEstimate: number;
  kellyPct: number;
  largestWin: number;
  largestLoss: number;
  avgHoldMinutes: number;
  avgWinHoldMinutes: number;
  avgLossHoldMinutes: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  tradingDays: number;
  winningDays: number;
  losingDays: number;
  breakevenDays: number;
  dayWinRate: number;
  avgDailyPnl: number;
  zellaScore: number;
  zellaBreakdown: {
    winRateScore: number;
    profitFactorScore: number;
    avgWinLossScore: number;
    maxDrawdownScore: number;
    recoveryScore: number;
    consistencyScore: number;
  };
}
