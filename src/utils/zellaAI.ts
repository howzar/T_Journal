import {
  AISettings,
  ChatMessage,
  Playbook,
  ToolCallBadge,
  Trade,
  TradingRule,
} from '../types';
import {
  computeDailyMap,
  computePlaybookStats,
  computeRuleAdherence,
  computeStats,
  formatCurrency,
  formatPct,
  getTradeDate,
  getTradeHour,
} from './analytics';

export interface ZellaContext {
  trades: Trade[];
  allTrades: Trade[];
  playbooks: Playbook[];
  rules: TradingRule[];
  settings: AISettings;
}

export interface ZellaActions {
  onAddRule: (rule: Omit<TradingRule, 'id' | 'createdAt'>) => void;
  onTagTrades: (tradeIds: string[], tag: string, mistake?: string) => number;
  onCreateNote: (title: string, content: string, folder: 'Pre-Market Plans' | 'Session Reviews' | 'Weekly Recaps' | 'Strategy Research' | 'Trade Notes', tags: string[]) => void;
}

export interface ZellaResponse {
  message: ChatMessage;
}

function buildCompactDataSnapshot(ctx: ZellaContext) {
  const stats = computeStats(ctx.trades);
  const pbStats = computePlaybookStats(ctx.trades, ctx.playbooks).map((p) => ({
    name: p.playbook.name,
    trades: p.stats.totalTrades,
    netPnl: Math.round(p.stats.netPnl),
    winRate: Number(p.stats.winRate.toFixed(1)),
    profitFactor: Number(p.stats.profitFactor.toFixed(2)),
    avgR: Number(p.stats.avgR.toFixed(2)),
  }));

  const byDow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => {
    const dt = ctx.trades.filter((t) => new Date(t.entryTime).getUTCDay() === idx);
    return { day, trades: dt.length, netPnl: Math.round(dt.reduce((s, t) => s + t.netPnl, 0)) };
  }).filter((d) => d.trades > 0);

  const byHour = Array.from({ length: 8 }, (_, i) => i + 9).map((h) => {
    const ht = ctx.trades.filter((t) => getTradeHour(t) === h);
    return { hour: `${h}:00`, trades: ht.length, netPnl: Math.round(ht.reduce((s, t) => s + t.netPnl, 0)) };
  }).filter((h) => h.trades > 0);

  const mistakesMap = new Map<string, { count: number; pnl: number }>();
  for (const t of ctx.trades) {
    for (const m of t.mistakes) {
      const cur = mistakesMap.get(m) || { count: 0, pnl: 0 };
      cur.count++;
      cur.pnl += t.netPnl;
      mistakesMap.set(m, cur);
    }
  }

  return {
    totalTrades: stats.totalTrades,
    netPnl: Math.round(stats.netPnl),
    winRate: Number(stats.winRate.toFixed(1)),
    profitFactor: Number(stats.profitFactor.toFixed(2)),
    avgWin: Math.round(stats.avgWin),
    avgLoss: Math.round(stats.avgLoss),
    zellaScore: stats.zellaScore,
    maxDrawdown: Math.round(stats.maxDrawdown),
    setups: pbStats,
    byDayOfWeek: byDow,
    byHour,
    mistakes: Array.from(mistakesMap.entries()).map(([name, v]) => ({ name, count: v.count, netPnl: Math.round(v.pnl) })),
    activeRules: ctx.rules.map((r) => r.title),
  };
}

// Local intelligent statistical engine + real write-back tool execution
function runLocalZellaEngine(
  prompt: string,
  ctx: ZellaContext,
  actions: ZellaActions
): ZellaResponse {
  const q = prompt.toLowerCase();
  const stats = computeStats(ctx.trades);
  const pbStats = computePlaybookStats(ctx.trades, ctx.playbooks);
  const toolCalls: ToolCallBadge[] = [];
  const sortedPb = [...pbStats].sort((a, b) => b.stats.netPnl - a.stats.netPnl);
  const bestPb = sortedPb[0];
  const worstPb = sortedPb[sortedPb.length - 1];

  const byDow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name, dow) => {
    const dt = ctx.trades.filter((t) => new Date(t.entryTime).getUTCDay() === dow);
    const s = computeStats(dt);
    return { name, dow, trades: dt.length, netPnl: s.netPnl, winRate: s.winRate };
  }).filter((d) => d.trades > 0);
  const worstDay = [...byDow].sort((a, b) => a.netPnl - b.netPnl)[0];
  const bestDay = [...byDow].sort((a, b) => b.netPnl - a.netPnl)[0];

  // Action: Add rule to Progress Tracker
  if (
    (q.includes('add a rule') || q.includes('add rule') || q.includes('create rule') || q.includes('progress tracker')) &&
    ctx.settings.allowWriteTools
  ) {
    let title = prompt.replace(/.*?(add a rule|add rule|create rule)[:\s]*/i, '').replace(/to (my )?progress tracker.*/i, '').trim();
    if (!title || title.length < 4) title = 'No VWAP Fade entries before 10:00 ET';
    const isFadeEarly = q.includes('vwap fade') && (q.includes('10') || q.includes('before'));
    const isMaxTrades = q.match(/max\s+(\d+)\s+trades?/i);
    actions.onAddRule({
      title: title.charAt(0).toUpperCase() + title.slice(1),
      description: 'Added directly by Zella AI Copilot based on your journal data.',
      metric: isFadeEarly ? 'no_setup_before_hour' : isMaxTrades ? 'max_trades_per_day' : 'manual',
      threshold: isFadeEarly ? 10 : isMaxTrades ? Number(isMaxTrades[1]) : undefined,
      setupFilter: isFadeEarly ? 'pb-vwap-fade' : undefined,
      active: true,
      source: 'zella-ai',
    });
    toolCalls.push({ tool: 'add_rule', detail: title, status: 'mutated' });
    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: 'Local Zella Engine',
        toolCalls,
        content: `Done — I added **"${title}"** directly to your **Progress Tracker** and started evaluating every trading day against it.\n\nOpen **Progress Tracker** to see your historical adherence streak and P&L impact on followed vs. broken days.`,
        suggestedActions: [
          { label: 'Why am I losing on Fridays?', prompt: 'Why do I keep losing on Fridays?' },
          { label: 'Auto-tag oversized losses', prompt: 'Tag every oversized loss as Overconfident' },
        ],
      },
    };
  }

  // Action: Tag trades directly
  if (
    (q.includes('tag ') || q.includes('label ')) &&
    (q.includes('loss') || q.includes('oversized') || q.includes('fade') || q.includes('drawdown') || q.includes('revenge') || q.includes('friday')) &&
    ctx.settings.allowWriteTools
  ) {
    let targetTrades = ctx.trades;
    let tagName = 'AI Flagged';
    let mistakeName: string | undefined;

    if (q.includes('overconfident')) {
      tagName = 'Overconfident';
      mistakeName = 'Oversizing';
    } else if (q.includes('late entry')) {
      tagName = 'Late Entry';
      mistakeName = 'Chased Entry';
    } else if (q.includes('friday')) {
      tagName = 'Friday Fatigue';
    } else if (q.includes('early')) {
      tagName = 'Early Entry';
      mistakeName = 'Early Entry';
    } else {
      const m = prompt.match(/as\s+["']?([^"'.]+)["']?/i);
      if (m) tagName = m[1].trim();
    }

    if (q.includes('oversized')) {
      const avgRisk = ctx.trades.reduce((s, t) => s + t.riskAmount, 0) / Math.max(1, ctx.trades.length);
      targetTrades = targetTrades.filter((t) => t.riskAmount > avgRisk * 1.25 && (q.includes('loss') ? t.netPnl < 0 : true));
    } else if (q.includes('fade')) {
      targetTrades = targetTrades.filter((t) => t.playbookId === 'pb-vwap-fade' && (q.includes('loss') ? t.netPnl < 0 : true));
    } else if (q.includes('friday')) {
      targetTrades = targetTrades.filter((t) => new Date(t.entryTime).getUTCDay() === 5 && (q.includes('loss') ? t.netPnl < 0 : true));
    } else if (q.includes('loss')) {
      targetTrades = targetTrades.filter((t) => t.netPnl < 0 && t.mae > t.riskAmount * 1.05);
    }

    const ids = targetTrades.map((t) => t.id);
    const affected = actions.onTagTrades(ids, tagName, mistakeName);
    toolCalls.push({ tool: 'list_trades', detail: `${ctx.trades.length} scanned`, status: 'ok' });
    toolCalls.push({ tool: 'tag_trades', detail: `${affected} tagged "${tagName}"`, status: 'mutated' });

    const totalCost = targetTrades.reduce((s, t) => s + t.netPnl, 0);
    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: 'Local Zella Engine',
        toolCalls,
        content: `Updated **${affected} trades** in your journal with the tag **\`${tagName}\`**${mistakeName ? ` (and mistake **\`${mistakeName}\`**)` : ''}.\n\n- Combined Net P&L of matched trades: **${formatCurrency(totalCost, false, true)}**\n- You can immediately inspect these inside **Trade View** or under **Reports → Tags & Mistakes**.`,
        suggestedActions: [
          { label: 'Save a weekly recap note', prompt: 'Write a weekly recap note to my Notebook' },
          { label: 'Show my A+ setup pattern', prompt: 'Show me my A+ setup pattern' },
        ],
      },
    };
  }

  // Action: Create note in Notebook
  if ((q.includes('write a') || q.includes('save a') || q.includes('create a')) && q.includes('note') && ctx.settings.allowWriteTools) {
    const title = `AI Review — ${new Date().toISOString().slice(0, 10)}`;
    const content = `## Snapshot (${stats.totalTrades} Trades)\n- Net P&L: **${formatCurrency(stats.netPnl, false, true)}**\n- Win Rate: **${formatPct(stats.winRate)}** | Profit Factor: **${stats.profitFactor.toFixed(2)}**\n- Zella Score: **${stats.zellaScore.toFixed(2)}**\n\n## Strongest Edge\n- **${bestPb?.playbook.name ?? 'N/A'}**: ${formatCurrency(bestPb?.stats.netPnl ?? 0, false, true)} (${formatPct(bestPb?.stats.winRate ?? 0)} WR, ${bestPb?.stats.profitFactor.toFixed(2)} PF)\n\n## Biggest Leak\n- **${worstPb?.playbook.name ?? 'N/A'}**: ${formatCurrency(worstPb?.stats.netPnl ?? 0, false, true)} (${formatPct(worstPb?.stats.winRate ?? 0)} WR)\n- Weakest Day: **${worstDay?.name ?? 'N/A'}** (${formatCurrency(worstDay?.netPnl ?? 0, false, true)})\n\n## Next Session Rule\nFocus size strictly on top 2 playbooks and stop taking counter-trend fades before 10:00 ET.`;
    actions.onCreateNote(title, content, 'Weekly Recaps', ['ai-review', 'summary']);
    toolCalls.push({ tool: 'run_report', detail: 'overview + setup', status: 'ok' });
    toolCalls.push({ tool: 'create_note', detail: title, status: 'mutated' });
    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: 'Local Zella Engine',
        toolCalls,
        content: `Saved **"${title}"** directly into your **Notebook → Weekly Recaps** folder with live numbers from your ${stats.totalTrades} filtered trades.\n\n- Net P&L: **${formatCurrency(stats.netPnl, false, true)}** (${formatPct(stats.winRate)} WR)\n- Top Setup: **${bestPb?.playbook.name}**\n- Main Leak: **${worstPb?.playbook.name}**`,
      },
    };
  }

  // Q: Top 2 setups / A+ setup pattern
  if (q.includes('top 2') || q.includes('a+ setup') || q.includes('best setup') || q.includes('profitable') || q.includes('what if')) {
    const top2 = sortedPb.slice(0, 2);
    const top2Pnl = top2.reduce((s, p) => s + p.stats.netPnl, 0);
    const othersPnl = stats.netPnl - top2Pnl;
    toolCalls.push({ tool: 'get_strategy_stats', detail: `${ctx.playbooks.length} playbooks`, status: 'ok' });
    toolCalls.push({ tool: 'run_report', detail: 'setup contribution', status: 'ok' });
    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: 'Local Zella Engine',
        toolCalls,
        content: `Your **top 2 setups** carry your entire edge:\n\n1. **${top2[0]?.playbook.name}** — **${formatCurrency(top2[0]?.stats.netPnl ?? 0, false, true)}** (${top2[0]?.stats.totalTrades} trades, ${formatPct(top2[0]?.stats.winRate ?? 0)} WR, PF ${top2[0]?.stats.profitFactor.toFixed(2)})\n2. **${top2[1]?.playbook.name}** — **${formatCurrency(top2[1]?.stats.netPnl ?? 0, false, true)}** (${top2[1]?.stats.totalTrades} trades, ${formatPct(top2[1]?.stats.winRate ?? 0)} WR, PF ${top2[1]?.stats.profitFactor.toFixed(2)})\n\nCombined Top-2 P&L: **${formatCurrency(top2Pnl, false, true)}** vs. all other setups: **${formatCurrency(othersPnl, false, true)}**.\n\n**Bottom line:** Dropping **${worstPb?.playbook.name}** (${formatCurrency(worstPb?.stats.netPnl ?? 0, false, true)}) immediately boosts your expectancy and Zella Score.`,
        suggestedActions: [
          { label: 'Add rule: No VWAP Fade before 10:00 ET', prompt: 'Add rule: No VWAP Fade before 10:00 ET to my Progress Tracker' },
          { label: 'Where are my biggest mistakes?', prompt: 'What mistakes are costing me the most money?' },
        ],
      },
    };
  }

  // Q: Friday / day of week / time of day
  if (q.includes('friday') || q.includes('day of week') || q.includes('hour') || q.includes('time') || q.includes('morning') || q.includes('9 am')) {
    const fri = ctx.trades.filter((t) => new Date(t.entryTime).getUTCDay() === 5);
    const friPm = fri.filter((t) => getTradeHour(t) >= 13);
    const friStats = computeStats(fri);
    const friPmStats = computeStats(friPm);
    const earlyFade = ctx.trades.filter((t) => t.playbookId === 'pb-vwap-fade' && getTradeHour(t) < 10);
    const earlyFadeStats = computeStats(earlyFade);

    toolCalls.push({ tool: 'list_trades', detail: `${ctx.trades.length} analyzed`, status: 'ok' });
    toolCalls.push({ tool: 'run_report', detail: 'days & hours', status: 'ok' });
    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: 'Local Zella Engine',
        toolCalls,
        content: `Here is what your **own clock** says:\n\n- **Worst day:** **${worstDay?.name}** at **${formatCurrency(worstDay?.netPnl ?? 0, false, true)}** (${worstDay?.trades} trades, ${formatPct(worstDay?.winRate ?? 0)} WR)\n- **Best day:** **${bestDay?.name}** at **${formatCurrency(bestDay?.netPnl ?? 0, false, true)}** (${bestDay?.trades} trades, ${formatPct(bestDay?.winRate ?? 0)} WR)\n- **Fridays total:** **${formatCurrency(friStats.netPnl, false, true)}** (${friStats.totalTrades} trades), of which **after 1:00 PM** = **${formatCurrency(friPmStats.netPnl, false, true)}** (${formatPct(friPmStats.winRate)} WR)\n- **Pre-10:00 ET VWAP Fades:** **${formatCurrency(earlyFadeStats.netPnl, false, true)}** across ${earlyFadeStats.totalTrades} trades (${formatPct(earlyFadeStats.winRate)} WR)\n\nSkipping **pre-10:00 ET VWAP Fades** and **Friday afternoons** flips your leak directly back into your P&L.`,
        suggestedActions: [
          { label: 'Tag Friday losses as Friday Fatigue', prompt: 'Tag every Friday loss as Friday Fatigue' },
          { label: 'Add rule: No VWAP Fade before 10:00 ET', prompt: 'Add rule: No VWAP Fade before 10:00 ET' },
        ],
      },
    };
  }

  // Q: Mistakes / revenge / tilt / losing / leak
  if (q.includes('mistake') || q.includes('revenge') || q.includes('leak') || q.includes('losing') || q.includes('hurt') || q.includes('size up') || q.includes('oversiz')) {
    const mMap = new Map<string, { count: number; pnl: number }>();
    for (const t of ctx.trades) {
      for (const m of t.mistakes) {
        const cur = mMap.get(m) || { count: 0, pnl: 0 };
        cur.count++;
        cur.pnl += t.netPnl;
        mMap.set(m, cur);
      }
    }
    const ranked = Array.from(mMap.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => a.pnl - b.pnl);
    const totalLeak = ranked.filter((r) => r.pnl < 0).reduce((s, r) => s + r.pnl, 0);

    toolCalls.push({ tool: 'detect_revenge_trades', detail: `${ranked.reduce((s, r) => s + r.count, 0)} flags`, status: 'ok' });
    toolCalls.push({ tool: 'run_report', detail: 'mistakes & tags', status: 'ok' });
    const lines = ranked.slice(0, 5).map(
      (r) => `- **${r.name}**: **${formatCurrency(r.pnl, false, true)}** (${r.count} trades)`
    );
    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: 'Local Zella Engine',
        toolCalls,
        content: `Your tagged behavioral mistakes cost you **${formatCurrency(totalLeak, false, true)}** in this period:\n\n${lines.join('\n') || '- No mistakes logged yet — run Auto-Tagging Agent!'}\n\n**Counterfactual:** Without those flagged mistakes, your Net P&L would sit near **${formatCurrency(stats.netPnl - totalLeak, false, true)}**.`,
        suggestedActions: [
          { label: 'Tag oversized losses as Overconfident', prompt: 'Tag every oversized loss as Overconfident' },
          { label: 'Write a weekly recap note', prompt: 'Write a weekly recap note to my Notebook' },
        ],
      },
    };
  }

  // Q: Default comprehensive executive briefing
  const ruleStats = computeRuleAdherence(ctx.trades, ctx.rules);
  const worstRule = [...ruleStats].sort((a, b) => a.adherencePct - b.adherencePct)[0];
  toolCalls.push({ tool: 'list_trades', detail: `${ctx.trades.length} trades`, status: 'ok' });
  toolCalls.push({ tool: 'get_strategy_stats', detail: `${ctx.playbooks.length} setups`, status: 'ok' });
  return {
    message: {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      timestamp: new Date().toISOString(),
      providerLabel: 'Local Zella Engine',
      toolCalls,
      content: `Here’s a live read on your **${stats.totalTrades} trades** (Zella Score: **${stats.zellaScore.toFixed(2)}**):\n\n- **Net P&L:** **${formatCurrency(stats.netPnl, false, true)}** | **Win Rate:** ${formatPct(stats.winRate)} | **Profit Factor:** ${stats.profitFactor.toFixed(2)}\n- **Avg Win / Avg Loss:** ${formatCurrency(stats.avgWin)} / ${formatCurrency(-stats.avgLoss)} (**${stats.avgWinLossRatio.toFixed(2)}x**)\n- **Strongest Playbook:** **${bestPb?.playbook.name}** (${formatCurrency(bestPb?.stats.netPnl ?? 0, false, true)})\n- **Biggest Drag:** **${worstPb?.playbook.name}** (${formatCurrency(worstPb?.stats.netPnl ?? 0, false, true)})\n${worstRule ? `- **Lowest Rule Adherence:** *${worstRule.rule.title}* (${formatPct(worstRule.adherencePct, 0)})` : ''}\n\nI can also **take actions** directly — try asking me to tag oversized losses, add a rule to Progress Tracker, or save a weekly recap note.`,
      suggestedActions: [
        { label: 'Show my A+ setup pattern', prompt: 'Show me my A+ setup pattern' },
        { label: 'What mistakes hurt me most?', prompt: 'What mistakes are costing me the most money?' },
        { label: 'Why do I lose on Fridays?', prompt: 'Why do I keep losing on Fridays?' },
        { label: 'Tag oversized losses', prompt: 'Tag every oversized loss as Overconfident' },
      ],
    },
  };
}

// Live BYOK LLM integration (Gemini, OpenAI, Anthropic, Custom OpenAI-compatible)
export async function askZellaAI(
  prompt: string,
  history: ChatMessage[],
  ctx: ZellaContext,
  actions: ZellaActions
): Promise<ZellaResponse> {
  const { settings } = ctx;
  if (settings.provider === 'local' || !settings.apiKey.trim()) {
    // Run local engine quickly with tiny simulated latency for crisp UX
    await new Promise((r) => setTimeout(r, 260));
    return runLocalZellaEngine(prompt, ctx, actions);
  }

  const snapshot = buildCompactDataSnapshot(ctx);
  const systemPrompt = `You are Zella AI, an expert trading journal analyst embedded inside ZellaJournal. You ONLY reference the trader's real data below. Be concise, sharp, data-backed, and markdown-formatted. Do not give financial advice or predict markets.\n\nLIVE JOURNAL SNAPSHOT:\n${JSON.stringify(snapshot, null, 2)}`;

  const recentMsgs = history.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content,
  }));

  try {
    let text = '';
    if (settings.provider === 'gemini') {
      const model = settings.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [
            ...recentMsgs.map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            })),
            { role: 'user', parts: [{ text: prompt }] },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      text = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response returned.';
    } else if (settings.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': settings.apiKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: settings.model || 'claude-3-5-sonnet-20241022',
          max_tokens: 900,
          system: systemPrompt,
          messages: [...recentMsgs, { role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = await res.json();
      text = data.content?.[0]?.text || 'No response returned.';
    } else {
      const base = (settings.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: settings.model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            ...recentMsgs,
            { role: 'user', content: prompt },
          ],
          temperature: 0.3,
        }),
      });
      if (!res.ok) throw new Error(`OpenAI-compatible HTTP ${res.status}`);
      const data = await res.json();
      text = data.choices?.[0]?.message?.content || 'No response returned.';
    }

    return {
      message: {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        providerLabel: `${settings.provider.toUpperCase()} (${settings.model})`,
        toolCalls: [
          { tool: 'list_trades', detail: `${ctx.trades.length} context`, status: 'ok' },
          { tool: 'get_strategy_stats', detail: 'injected', status: 'ok' },
        ],
        content: text,
      },
    };
  } catch (err) {
    const fallback = runLocalZellaEngine(prompt, ctx, actions);
    fallback.message.content = `> Live ${settings.provider} call failed (${err instanceof Error ? err.message : 'network error'}). Showing Local Zella Engine result instead:\n\n${fallback.message.content}`;
    fallback.message.providerLabel = 'Local Fallback';
    return fallback;
  }
}

// Run Auto-Tagging Agent (AT-02) across trades
export function runAutoTagger(trades: Trade[]): { updated: Trade[]; affectedCount: number } {
  const avgRisk = trades.reduce((s, t) => s + t.riskAmount, 0) / Math.max(1, trades.length);
  let affected = 0;

  const updated = trades.map((t) => {
    const nextTags = new Set(t.tags);
    const nextMistakes = new Set(t.mistakes);
    const dow = new Date(t.entryTime).getUTCDay();
    const hour = getTradeHour(t);
    const beforeSize = nextTags.size + nextMistakes.size;

    if (t.mae > t.riskAmount * 1.1 && t.netPnl < 0) nextTags.add('High Heat');
    if (t.rMultiple >= 2.0) nextTags.add('A+ Execution');
    if (t.riskAmount > avgRisk * 1.35) nextTags.add('Oversized');
    if (dow === 5 && hour >= 13 && t.netPnl < 0) nextTags.add('Friday Fatigue');
    if (t.playbookId === 'pb-vwap-fade' && hour < 10 && t.netPnl < 0) {
      nextTags.add('Early Fade');
      nextMistakes.add('Early Entry');
    }

    const changed = nextTags.size + nextMistakes.size !== beforeSize;
    if (changed) affected++;
    return changed
      ? {
          ...t,
          tags: Array.from(nextTags),
          mistakes: Array.from(nextMistakes),
          autoTagged: true,
        }
      : t;
  });

  return { updated, affectedCount: affected };
}

// Generate AI Session Review (SR-03) for a specific trading date
export function generateSessionReview(date: string, trades: Trade[], rules: TradingRule[]): string {
  const dayTrades = trades.filter((t) => getTradeDate(t) === date);
  if (dayTrades.length === 0) return 'No trades logged for this date yet.';
  const stats = computeStats(dayTrades);
  const adherence = computeRuleAdherence(dayTrades, rules);
  const broken = adherence.filter((r) => r.daysEvaluated[0] && !r.daysEvaluated[0].followed);
  const mistakes = Array.from(new Set(dayTrades.flatMap((t) => t.mistakes)));
  const bestTrade = [...dayTrades].sort((a, b) => b.netPnl - a.netPnl)[0];
  const worstTrade = [...dayTrades].sort((a, b) => a.netPnl - b.netPnl)[0];

  return `Session finished **${formatCurrency(stats.netPnl, false, true)}** across **${stats.totalTrades} trades** (${formatPct(stats.winRate, 0)} WR, ${stats.avgR.toFixed(2)} avg R).\n• **Best trade:** ${bestTrade.symbol} ${bestTrade.side} (${formatCurrency(bestTrade.netPnl, false, true)} / ${bestTrade.rMultiple.toFixed(2)}R).\n• **Worst trade:** ${worstTrade.symbol} ${worstTrade.side} (${formatCurrency(worstTrade.netPnl, false, true)} / ${worstTrade.rMultiple.toFixed(2)}R).\n• **Rule check:** ${broken.length === 0 ? 'All active Progress Tracker rules respected!' : `${broken.length} rule(s) broken — ${broken.map((b) => b.rule.title).join(', ')}.`}\n• **Mistakes flagged:** ${mistakes.length > 0 ? mistakes.join(', ') : 'None — clean execution.'}`;
}

// Generate Pre-Market Sentiment Briefing (SA-01)
export function generateSentimentBrief(trades: Trade[]): string {
  const symMap = new Map<string, number>();
  for (const t of trades) symMap.set(t.symbol, (symMap.get(t.symbol) ?? 0) + 1);
  const topSyms = Array.from(symMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s);
  const daily = computeDailyMap(trades).slice(-5);
  const recentPnl = daily.reduce((s, d) => s + d.netPnl, 0);

  return `Top focus symbols detected from your history: **${topSyms.join(', ') || 'SPY, QQQ, NVDA'}**.\n5-day momentum: **${formatCurrency(recentPnl, false, true)}** across ${daily.length} sessions.\n• **Bias & Regime:** Favor A+ breakout/reclaim continuation setups after the first 5m range closes.\n• **Guardrail:** Avoid mean-reversion VWAP fades before 10:00 ET and keep size flat if prior trade closed green.`;
}
