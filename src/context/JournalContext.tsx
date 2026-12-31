import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Account,
  AgentLogEntry,
  AISettings,
  ChatMessage,
  DateRangeKey,
  DayJournalEntry,
  NavRoute,
  NotebookNote,
  Playbook,
  Trade,
  TradingRule,
  ZellaAgent,
} from '../types';
import {
  DEFAULT_AI_SETTINGS,
  INITIAL_ACCOUNTS,
  INITIAL_AGENT_LOGS,
  INITIAL_AGENTS,
  INITIAL_JOURNAL_ENTRIES,
  INITIAL_NOTES,
  INITIAL_PLAYBOOKS,
  INITIAL_RULES,
} from '../data/seed';
import { computeAccountBalance, computeStats, filterTrades } from '../utils/analytics';
import {
  convertDhanLegsToTrades,
  fetchDhanTrades,
  getISTParts,
  getNextDhanAutoSyncLabel,
  loadDhanConfig,
  saveDhanConfig,
} from '../utils/dhan';
import { runAutoTagger } from '../utils/zellaAI';

interface Toast {
  id: string;
  message: string;
  kind: 'success' | 'info' | 'warning';
}

interface PersistedState {
  accounts: Account[];
  trades: Trade[];
  playbooks: Playbook[];
  journalEntries: Record<string, DayJournalEntry>;
  notes: NotebookNote[];
  rules: TradingRule[];
  agents: ZellaAgent[];
  agentLogs: AgentLogEntry[];
  chatMessages: ChatMessage[];
  aiSettings: AISettings;
}

const STORAGE_KEY = 'zellajournal_state_v2';
const LEGACY_STORAGE_KEY = 'zellajournal_state_v1';

function isDhanTrade(t: Trade): boolean {
  return t.id.startsWith('dhan-') || t.tags.includes('DhanHQ');
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        accounts:
          Array.isArray(parsed.accounts) && parsed.accounts.length > 0
            ? parsed.accounts.map((a) => ({ ...a, currency: 'INR' as const }))
            : INITIAL_ACCOUNTS,
        trades: Array.isArray(parsed.trades) ? parsed.trades : [],
        playbooks: parsed.playbooks ?? INITIAL_PLAYBOOKS,
        journalEntries: parsed.journalEntries ?? INITIAL_JOURNAL_ENTRIES,
        notes: parsed.notes ?? INITIAL_NOTES,
        rules: parsed.rules ?? INITIAL_RULES,
        agents: parsed.agents ?? INITIAL_AGENTS,
        agentLogs: parsed.agentLogs ?? INITIAL_AGENT_LOGS,
        chatMessages: parsed.chatMessages ?? [],
        aiSettings: { ...DEFAULT_AI_SETTINGS, ...(parsed.aiSettings ?? {}) },
      };
    }

    // One-time migration from v1: DROP all demo trades & US accounts, KEEP real Dhan trades + user settings
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<PersistedState>;
      const keptDhanTrades = (legacy.trades ?? [])
        .filter(isDhanTrade)
        .map((t) => ({ ...t, accountId: 'acc-dhan' }));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return {
        accounts: INITIAL_ACCOUNTS,
        trades: keptDhanTrades,
        playbooks: legacy.playbooks ?? INITIAL_PLAYBOOKS,
        journalEntries: INITIAL_JOURNAL_ENTRIES,
        notes: INITIAL_NOTES,
        rules: legacy.rules ?? INITIAL_RULES,
        agents: legacy.agents ?? INITIAL_AGENTS,
        agentLogs: INITIAL_AGENT_LOGS,
        chatMessages: [],
        aiSettings: { ...DEFAULT_AI_SETTINGS, ...(legacy.aiSettings ?? {}) },
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    accounts: INITIAL_ACCOUNTS,
    trades: [],
    playbooks: INITIAL_PLAYBOOKS,
    journalEntries: INITIAL_JOURNAL_ENTRIES,
    notes: INITIAL_NOTES,
    rules: INITIAL_RULES,
    agents: INITIAL_AGENTS,
    agentLogs: INITIAL_AGENT_LOGS,
    chatMessages: [],
    aiSettings: DEFAULT_AI_SETTINGS,
  };
}

interface JournalContextValue {
  route: NavRoute;
  setRoute: (r: NavRoute) => void;
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  selectedTradeId: string | null;
  setSelectedTradeId: (id: string | null) => void;
  selectedAccountId: string | 'ALL';
  setSelectedAccountId: (id: string | 'ALL') => void;
  dateRange: DateRangeKey;
  setDateRange: (r: DateRangeKey) => void;
  hideAmounts: boolean;
  setHideAmounts: (v: boolean) => void;
  showAddTradeModal: boolean;
  setShowAddTradeModal: (v: boolean) => void;
  showCopilotDrawer: boolean;
  setShowCopilotDrawer: (v: boolean) => void;
  toasts: Toast[];
  pushToast: (message: string, kind?: Toast['kind']) => void;

  // Data
  accounts: Account[];
  trades: Trade[];
  filteredTrades: Trade[];
  playbooks: Playbook[];
  journalEntries: Record<string, DayJournalEntry>;
  notes: NotebookNote[];
  rules: TradingRule[];
  agents: ZellaAgent[];
  agentLogs: AgentLogEntry[];
  chatMessages: ChatMessage[];
  aiSettings: AISettings;
  stats: ReturnType<typeof computeStats>;
  dhanAutoSyncEnabled: boolean;
  setDhanAutoSyncEnabled: (enabled: boolean) => void;
  dhanLastAutoSync: string | null;
  dhanLastAutoSyncStatus: string;
  dhanNextAutoSync: string;

  // Mutations
  addTrade: (t: Trade) => void;
  addTradesBulk: (newTrades: Trade[], opts?: { silentIfEmpty?: boolean }) => number;
  updateTrade: (id: string, patch: Partial<Trade>) => void;
  deleteTrade: (id: string) => void;
  tagTradesBulk: (ids: string[], tag: string, mistake?: string) => number;
  assignPlaybookBulk: (ids: string[], playbookId: string | null) => void;
  addAccount: (acc: Omit<Account, 'id' | 'lastSynced' | 'currentBalance'>) => Account;
  syncBroker: (accountId?: string) => void;
  clearNonDhanTrades: () => void;
  upsertJournalEntry: (date: string, patch: Partial<DayJournalEntry>) => void;
  addNote: (note: Omit<NotebookNote, 'id' | 'updatedAt'>) => NotebookNote;
  updateNote: (id: string, patch: Partial<NotebookNote>) => void;
  deleteNote: (id: string) => void;
  addPlaybook: (pb: Omit<Playbook, 'id' | 'createdAt'>) => void;
  updatePlaybook: (id: string, patch: Partial<Playbook>) => void;
  deletePlaybook: (id: string) => void;
  addRule: (rule: Omit<TradingRule, 'id' | 'createdAt'>) => void;
  toggleRule: (id: string) => void;
  deleteRule: (id: string) => void;
  addAgent: (agent: Omit<ZellaAgent, 'id' | 'runsCount'>) => void;
  toggleAgent: (id: string) => void;
  runAgentNow: (agentId: string) => void;
  pushChatMessage: (msg: ChatMessage) => void;
  clearChat: () => void;
  updateAISettings: (patch: Partial<AISettings>) => void;
  resetDemoData: () => void;
}

const JournalContext = createContext<JournalContextValue | null>(null);

export const JournalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>('2026-12-30');
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | 'ALL'>('ALL');
  const [dateRange, setDateRange] = useState<DateRangeKey>('90D');
  const [hideAmounts, setHideAmounts] = useState<boolean>(false);
  const [showAddTradeModal, setShowAddTradeModal] = useState(false);
  const [showCopilotDrawer, setShowCopilotDrawer] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dhanAutoSyncEnabled, setDhanAutoSyncEnabledState] = useState<boolean>(
    () => loadDhanConfig().autoSyncEnabled
  );
  const [dhanLastAutoSync, setDhanLastAutoSync] = useState<string | null>(null);
  const [dhanLastAutoSyncStatus, setDhanLastAutoSyncStatus] = useState<string>('Armed · waiting for next 09:30–16:00 IST slot');
  const [dhanNextAutoSync, setDhanNextAutoSync] = useState<string>(() => getNextDhanAutoSyncLabel());
  const lastDhanSlotRef = useRef<string>('');
  const dhanSyncingRef = useRef<boolean>(false);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Global Cmd/Ctrl+K shortcut for Zella AI Copilot
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCopilotDrawer((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pushToast = (message: string, kind: Toast['kind'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
  };

  const accountsWithBalances = useMemo(
    () =>
      state.accounts.map((acc) => ({
        ...acc,
        currentBalance: computeAccountBalance(acc, state.trades),
      })),
    [state.accounts, state.trades]
  );

  const filteredTrades = useMemo(
    () => filterTrades(state.trades, selectedAccountId, dateRange),
    [state.trades, selectedAccountId, dateRange]
  );

  const startingEquity = useMemo(() => {
    if (selectedAccountId === 'ALL') {
      return state.accounts.reduce((s, a) => s + a.startingBalance, 0);
    }
    return state.accounts.find((a) => a.id === selectedAccountId)?.startingBalance ?? 100000;
  }, [state.accounts, selectedAccountId]);

  const stats = useMemo(
    () => computeStats(filteredTrades, startingEquity),
    [filteredTrades, startingEquity]
  );

  const addTrade = (t: Trade) => {
    setState((prev) => {
      const nextTrades = [t, ...prev.trades].sort((a, b) => b.entryTime.localeCompare(a.entryTime));
      return { ...prev, trades: nextTrades };
    });
    pushToast(`Logged ${t.symbol} ${t.side} (${t.netPnl >= 0 ? '+' : ''}₹${t.netPnl.toFixed(0)})`);
  };

  const addTradesBulk = (
    newTrades: Trade[],
    opts?: { silentIfEmpty?: boolean }
  ): number => {
    if (newTrades.length === 0) return 0;
    const existingIds = new Set(state.trades.map((t) => t.id));
    const uniqueNew = newTrades.filter((t) => !existingIds.has(t.id));
    if (uniqueNew.length === 0) {
      if (!opts?.silentIfEmpty) {
        pushToast('All trades from this sync are already imported.', 'info');
      }
      return 0;
    }

    setState((prev) => {
      const prevIds = new Set(prev.trades.map((t) => t.id));
      const fresh = newTrades.filter((t) => !prevIds.has(t.id));
      if (fresh.length === 0) return prev;
      let combined = [...fresh, ...prev.trades].sort((a, b) =>
        b.entryTime.localeCompare(a.entryTime)
      );
      let tagCount = 0;
      if (prev.aiSettings.autoRunTaggerOnImport) {
        const res = runAutoTagger(combined);
        combined = res.updated;
        tagCount = res.affectedCount;
      }
      const logs: AgentLogEntry[] = tagCount
        ? [
            {
              id: `log-${Date.now()}`,
              agentId: 'ag-at02',
              agentCode: 'AT-02',
              timestamp: new Date().toISOString(),
              summary: `Auto-tagged ${tagCount} trades immediately after import.`,
              affectedCount: tagCount,
              kind: 'tag',
            },
            ...prev.agentLogs,
          ]
        : prev.agentLogs;
      return { ...prev, trades: combined, agentLogs: logs };
    });
    const skipped = newTrades.length - uniqueNew.length;
    pushToast(
      skipped > 0
        ? `Imported ${uniqueNew.length} new trades (${skipped} duplicates skipped).`
        : `Imported ${uniqueNew.length} trades cleanly.`
    );
    return uniqueNew.length;
  };

  const setDhanAutoSyncEnabled = (enabled: boolean) => {
    setDhanAutoSyncEnabledState(enabled);
    const cfg = loadDhanConfig();
    saveDhanConfig({ ...cfg, autoSyncEnabled: enabled });
    setDhanNextAutoSync(getNextDhanAutoSyncLabel());
    setDhanLastAutoSyncStatus(
      enabled ? 'Armed · every 30 min (09:30–16:00 IST)' : 'Paused'
    );
    pushToast(
      enabled
        ? 'Dhan auto-sync enabled (every 30 min, 09:30–16:00 IST).'
        : 'Dhan auto-sync paused.',
      'info'
    );
  };

  // Automatic DhanHQ v2 sync every 30 minutes between 09:30 and 16:00 IST (Mon–Fri)
  const addTradesBulkRef = useRef(addTradesBulk);
  addTradesBulkRef.current = addTradesBulk;
  const accountsRef = useRef(state.accounts);
  accountsRef.current = state.accounts;

  useEffect(() => {
    if (!dhanAutoSyncEnabled) return;

    const tick = async () => {
      const now = new Date();
      setDhanNextAutoSync(getNextDhanAutoSyncLabel(now));
      const ist = getISTParts(now);

      if (!ist.inMarketWindow) return;
      // Trigger on :00 and :30 slots (within the 30-min slot once per slotKey)
      if (ist.slotKey === lastDhanSlotRef.current || dhanSyncingRef.current) return;
      // Avoid firing a 09:00 slot (only 09:30 onward)
      if (ist.totalMinutes < 9 * 60 + 30 || ist.totalMinutes > 16 * 60) return;

      lastDhanSlotRef.current = ist.slotKey;
      dhanSyncingRef.current = true;
      try {
        const cfg = loadDhanConfig();
        const rawLegs = await fetchDhanTrades(cfg, 'today');
        const dhanAcc = accountsRef.current.find((a) =>
          a.broker.toLowerCase().includes('dhan')
        );
        const targetAccId = dhanAcc?.id ?? accountsRef.current[0]?.id ?? 'acc-main';
        const { trades: matched, openLegsCount } = convertDhanLegsToTrades(rawLegs, targetAccId);
        const added = addTradesBulkRef.current(matched, { silentIfEmpty: true });
        setDhanLastAutoSync(new Date().toISOString());
        setDhanLastAutoSyncStatus(
          `OK (${ist.slotKey.slice(11)} IST) · ${added} new trade(s), ${openLegsCount} open leg(s)`
        );
        if (dhanAcc) {
          setState((prev) => ({
            ...prev,
            accounts: prev.accounts.map((a) =>
              a.id === dhanAcc.id ? { ...a, lastSynced: new Date().toISOString() } : a
            ),
          }));
        }
      } catch (err) {
        setDhanLastAutoSync(new Date().toISOString());
        setDhanLastAutoSyncStatus(
          `Skipped (${ist.slotKey.slice(11)} IST) · ${
            err instanceof Error ? err.message : 'Proxy offline'
          }`
        );
      } finally {
        dhanSyncingRef.current = false;
      }
    };

    const timer = window.setInterval(tick, 30 * 1000);
    tick();
    return () => window.clearInterval(timer);
  }, [dhanAutoSyncEnabled]);

  const updateTrade = (id: string, patch: Partial<Trade>) => {
    setState((prev) => ({
      ...prev,
      trades: prev.trades.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const deleteTrade = (id: string) => {
    setState((prev) => ({ ...prev, trades: prev.trades.filter((t) => t.id !== id) }));
    if (selectedTradeId === id) setSelectedTradeId(null);
    pushToast('Trade deleted.', 'info');
  };

  const tagTradesBulk = (ids: string[], tag: string, mistake?: string): number => {
    const idSet = new Set(ids);
    let count = 0;
    setState((prev) => ({
      ...prev,
      trades: prev.trades.map((t) => {
        if (!idSet.has(t.id)) return t;
        const nextTags = Array.from(new Set([...t.tags, tag]));
        const nextMistakes = mistake ? Array.from(new Set([...t.mistakes, mistake])) : t.mistakes;
        count++;
        return { ...t, tags: nextTags, mistakes: nextMistakes, autoTagged: true };
      }),
    }));
    return ids.length || count;
  };

  const assignPlaybookBulk = (ids: string[], playbookId: string | null) => {
    const idSet = new Set(ids);
    setState((prev) => ({
      ...prev,
      trades: prev.trades.map((t) => (idSet.has(t.id) ? { ...t, playbookId } : t)),
    }));
    pushToast(`Assigned playbook to ${ids.length} trades.`);
  };

  const addAccount = (acc: Omit<Account, 'id' | 'lastSynced' | 'currentBalance'>): Account => {
    const newAcc: Account = {
      ...acc,
      id: `acc-${Date.now()}`,
      currentBalance: acc.startingBalance,
      lastSynced: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, accounts: [...prev.accounts, newAcc] }));
    pushToast(`Connected ${acc.name} (${acc.broker}).`);
    return newAcc;
  };

  const syncBroker = async (accountId?: string) => {
    const cfg = loadDhanConfig();
    const targetId = accountId ?? state.accounts.find((a) => a.broker.toLowerCase().includes('dhan'))?.id ?? 'acc-dhan';
    try {
      const rawLegs = await fetchDhanTrades(cfg, 'today');
      const { trades: matched, openLegsCount } = convertDhanLegsToTrades(rawLegs, targetId);
      const added = addTradesBulk(matched, { silentIfEmpty: true });
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === targetId ? { ...a, lastSynced: now } : a
        ),
      }));
      setDhanLastAutoSync(now);
      setDhanLastAutoSyncStatus(
        `OK (manual) · ${added} new trade(s), ${openLegsCount} open leg(s)`
      );
      pushToast(
        added > 0
          ? `Synced ${added} new Dhan trade(s).`
          : `Dhan synced — no new closed trades (${openLegsCount} open leg(s)).`,
        added > 0 ? 'success' : 'info'
      );
    } catch (err) {
      pushToast(
        err instanceof Error
          ? `Dhan sync failed: ${err.message} (check npm run dhan-proxy & .env)`
          : 'Dhan sync failed — start npm run dhan-proxy.',
        'warning'
      );
    }
  };

  const clearNonDhanTrades = () => {
    const before = state.trades.length;
    const kept = state.trades.filter(isDhanTrade);
    const removed = before - kept.length;
    setState((prev) => ({
      ...prev,
      trades: prev.trades.filter(isDhanTrade),
    }));
    pushToast(
      removed > 0
        ? `Removed ${removed} non-Dhan trade(s). Kept ${kept.length} Dhan trade(s).`
        : 'No non-Dhan trades found.',
      'info'
    );
  };

  const upsertJournalEntry = (date: string, patch: Partial<DayJournalEntry>) => {
    setState((prev) => {
      const existing: DayJournalEntry = prev.journalEntries[date] ?? {
        date,
        preMarketBias: 'Neutral',
        preMarketNotes: '',
        keyLevels: '',
        postSessionNotes: '',
        planAdherenceScore: 80,
        mood: 'Balanced',
      };
      return {
        ...prev,
        journalEntries: { ...prev.journalEntries, [date]: { ...existing, ...patch } },
      };
    });
  };

  const addNote = (note: Omit<NotebookNote, 'id' | 'updatedAt'>): NotebookNote => {
    const created: NotebookNote = {
      ...note,
      id: `note-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, notes: [created, ...prev.notes] }));
    pushToast(`Saved note "${note.title}"`);
    return created;
  };

  const updateNote = (id: string, patch: Partial<NotebookNote>) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      ),
    }));
  };

  const deleteNote = (id: string) => {
    setState((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== id) }));
    pushToast('Note removed.', 'info');
  };

  const addPlaybook = (pb: Omit<Playbook, 'id' | 'createdAt'>) => {
    const created: Playbook = {
      ...pb,
      id: `pb-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, playbooks: [...prev.playbooks, created] }));
    pushToast(`Created playbook "${pb.name}"`);
  };

  const updatePlaybook = (id: string, patch: Partial<Playbook>) => {
    setState((prev) => ({
      ...prev,
      playbooks: prev.playbooks.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const deletePlaybook = (id: string) => {
    setState((prev) => ({ ...prev, playbooks: prev.playbooks.filter((p) => p.id !== id) }));
    pushToast('Playbook deleted.', 'info');
  };

  const addRule = (rule: Omit<TradingRule, 'id' | 'createdAt'>) => {
    const created: TradingRule = {
      ...rule,
      id: `rule-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      rules: [created, ...prev.rules],
      agentLogs:
        rule.source === 'zella-ai'
          ? [
              {
                id: `log-${Date.now()}`,
                agentId: 'ag-sr03',
                agentCode: 'AI',
                timestamp: new Date().toISOString(),
                summary: `Added rule to Progress Tracker: "${rule.title}"`,
                kind: 'rule',
              },
              ...prev.agentLogs,
            ]
          : prev.agentLogs,
    }));
    pushToast(`Added rule "${rule.title}"`);
  };

  const toggleRule = (id: string) => {
    setState((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)),
    }));
  };

  const deleteRule = (id: string) => {
    setState((prev) => ({ ...prev, rules: prev.rules.filter((r) => r.id !== id) }));
    pushToast('Rule deleted.', 'info');
  };

  const addAgent = (agent: Omit<ZellaAgent, 'id' | 'runsCount'>) => {
    const created: ZellaAgent = {
      ...agent,
      id: `ag-${Date.now()}`,
      runsCount: 0,
    };
    setState((prev) => ({
      ...prev,
      agents: [...prev.agents, created],
      agentLogs: [
        {
          id: `log-${Date.now()}`,
          agentId: created.id,
          agentCode: created.code,
          timestamp: new Date().toISOString(),
          summary: `Deployed custom agent "${created.name}".`,
          kind: 'info',
        },
        ...prev.agentLogs,
      ],
    }));
    pushToast(`Deployed agent ${agent.code}: ${agent.name}`);
  };

  const toggleAgent = (id: string) => {
    setState((prev) => ({
      ...prev,
      agents: prev.agents.map((a) => (a.id === id ? { ...a, active: !a.active } : a)),
    }));
  };

  const runAgentNow = (agentId: string) => {
    const agent = state.agents.find((a) => a.id === agentId);
    if (!agent) return;
    if (agent.role === 'Auto-Tagger' || agent.role === 'Custom') {
      const { updated, affectedCount } = runAutoTagger(state.trades);
      setState((prev) => ({
        ...prev,
        trades: updated,
        agents: prev.agents.map((a) =>
          a.id === agentId
            ? { ...a, lastRun: new Date().toISOString(), runsCount: a.runsCount + 1 }
            : a
        ),
        agentLogs: [
          {
            id: `log-${Date.now()}`,
            agentId,
            agentCode: agent.code,
            timestamp: new Date().toISOString(),
            summary: `${agent.name} scanned ${state.trades.length} trades and updated ${affectedCount} entries.`,
            affectedCount,
            kind: agent.role === 'Custom' ? 'alert' : 'tag',
          },
          ...prev.agentLogs,
        ],
      }));
      pushToast(`${agent.code} updated ${affectedCount} trades.`);
    } else if (agent.role === 'Backtester') {
      setRoute('replay');
      pushToast('Opened Backtesting Lab (BT-04).', 'info');
    } else {
      setState((prev) => ({
        ...prev,
        agents: prev.agents.map((a) =>
          a.id === agentId
            ? { ...a, lastRun: new Date().toISOString(), runsCount: a.runsCount + 1 }
            : a
        ),
        agentLogs: [
          {
            id: `log-${Date.now()}`,
            agentId,
            agentCode: agent.code,
            timestamp: new Date().toISOString(),
            summary: `${agent.name} completed analysis run for ${selectedDate}.`,
            kind: agent.role === 'Session Review' ? 'review' : 'info',
          },
          ...prev.agentLogs,
        ],
      }));
      pushToast(`${agent.code} run complete!`);
    }
  };

  const pushChatMessage = (msg: ChatMessage) => {
    setState((prev) => ({ ...prev, chatMessages: [...prev.chatMessages, msg] }));
  };

  const clearChat = () => {
    setState((prev) => ({ ...prev, chatMessages: [] }));
  };

  const updateAISettings = (patch: Partial<AISettings>) => {
    setState((prev) => ({ ...prev, aiSettings: { ...prev.aiSettings, ...patch } }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    setState({
      accounts: INITIAL_ACCOUNTS,
      trades: [],
      playbooks: INITIAL_PLAYBOOKS,
      journalEntries: INITIAL_JOURNAL_ENTRIES,
      notes: INITIAL_NOTES,
      rules: INITIAL_RULES,
      agents: INITIAL_AGENTS,
      agentLogs: INITIAL_AGENT_LOGS,
      chatMessages: [],
      aiSettings: DEFAULT_AI_SETTINGS,
    });
    pushToast('Cleared workspace to clean Dhan-only state.', 'info');
  };

  return (
    <JournalContext.Provider
      value={{
        route,
        setRoute,
        selectedDate,
        setSelectedDate,
        selectedTradeId,
        setSelectedTradeId,
        selectedAccountId,
        setSelectedAccountId,
        dateRange,
        setDateRange,
        hideAmounts,
        setHideAmounts,
        showAddTradeModal,
        setShowAddTradeModal,
        showCopilotDrawer,
        setShowCopilotDrawer,
        toasts,
        pushToast,
        accounts: accountsWithBalances,
        trades: state.trades,
        filteredTrades,
        playbooks: state.playbooks,
        journalEntries: state.journalEntries,
        notes: state.notes,
        rules: state.rules,
        agents: state.agents,
        agentLogs: state.agentLogs,
        chatMessages: state.chatMessages,
        aiSettings: state.aiSettings,
        stats,
        dhanAutoSyncEnabled,
        setDhanAutoSyncEnabled,
        dhanLastAutoSync,
        dhanLastAutoSyncStatus,
        dhanNextAutoSync,
        addTrade,
        addTradesBulk,
        updateTrade,
        deleteTrade,
        tagTradesBulk,
        assignPlaybookBulk,
        addAccount,
        syncBroker,
        clearNonDhanTrades,
        upsertJournalEntry,
        addNote,
        updateNote,
        deleteNote,
        addPlaybook,
        updatePlaybook,
        deletePlaybook,
        addRule,
        toggleRule,
        deleteRule,
        addAgent,
        toggleAgent,
        runAgentNow,
        pushChatMessage,
        clearChat,
        updateAISettings,
        resetDemoData,
      }}
    >
      {children}
    </JournalContext.Provider>
  );
};

export function useJournal() {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error('useJournal must be used within JournalProvider');
  return ctx;
}
