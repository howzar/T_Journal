import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Play,
  Plus,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { askZellaAI } from '../utils/zellaAI';
import { MarkdownLite } from '../components/MarkdownLite';

const STARTER_PROMPTS = [
  'Why do I keep losing on Fridays?',
  'Show me my A+ setup pattern.',
  'What mistakes are costing me the most money?',
  'Tag every oversized loss as Overconfident',
  'Add rule: No VWAP Fade before 10:00 ET to my Progress Tracker',
  'Write a weekly recap note to my Notebook',
];

export const ZellaAIPage: React.FC = () => {
  const {
    filteredTrades,
    trades,
    playbooks,
    rules,
    aiSettings,
    chatMessages,
    pushChatMessage,
    addRule,
    tagTradesBulk,
    addNote,
    agents,
    agentLogs,
    toggleAgent,
    runAgentNow,
    addAgent,
    setRoute,
  } = useJournal();

  const [tab, setTab] = useState<'ask' | 'agents' | 'workflow'>('ask');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Custom agent builder state
  const [customDesc, setCustomDesc] = useState('');
  const [customName, setCustomName] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, loading]);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setInput('');
    pushChatMessage({
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    });
    setLoading(true);
    try {
      const res = await askZellaAI(
        trimmed,
        chatMessages,
        { trades: filteredTrades, allTrades: trades, playbooks, rules, settings: aiSettings },
        {
          onAddRule: addRule,
          onTagTrades: tagTradesBulk,
          onCreateNote: (title, content, folder, tags) =>
            addNote({ title, content, folder, tags, aiGenerated: true }),
        }
      );
      pushChatMessage(res.message);
    } finally {
      setLoading(false);
    }
  };

  const buildCustomAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDesc.trim()) return;
    const codeNum = String(agents.length + 1).padStart(2, '0');
    const name = customName.trim() || `Custom Agent ${codeNum}`;
    addAgent({
      code: `CA-${codeNum}`,
      name,
      role: 'Custom',
      category: 'YOUR RULES',
      description: customDesc.trim(),
      instruction: customDesc.trim(),
      trigger: 'Every new trade or manual scan',
      action: 'Auto-flag matching trades & notify Activity Log',
      active: true,
      accentColor: '#d700be',
    });
    setCustomDesc('');
    setCustomName('');
  };

  return (
    <div className="space-y-5">
      {/* Dark Hero Banner */}
      <div className="rounded-2xl bg-[#0e0b1d] text-white p-6 border border-purple-500/20 relative overflow-hidden">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/30 text-[10px] font-mono font-bold text-purple-200 uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
              Zella AI · {aiSettings.provider === 'local' ? 'Local Engine' : `Live ${aiSettings.provider.toUpperCase()}`}
            </div>
            <h2 className="font-display font-bold text-2xl">
              Your AI Trading Assistant That <span className="zella-gradient-text">Knows Your Trades</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              Grounded in {filteredTrades.length} trades, {playbooks.length} playbooks, and {rules.length} active discipline rules. Ask questions or give it jobs — Zella writes straight back to your journal.
            </p>
          </div>
          <div className="flex bg-white/10 p-1 rounded-xl gap-1">
            {(
              [
                ['ask', 'Ask Zella'],
                ['agents', `Agents (${agents.length})`],
                ['workflow', 'Daily Workflow'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  tab === id ? 'bg-white text-[#141026]' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tab 1: Ask Zella */}
      {tab === 'ask' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 zella-card flex flex-col h-[540px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#141026] text-xs font-mono text-purple-200 flex items-center justify-between">
              <span>ask_zella.sh · LIVE CONTEXT ({filteredTrades.length} trades)</span>
              <button onClick={() => setRoute('integrations')} className="text-[10px] underline text-pink-300 cursor-pointer">
                Configure LLM / API Key →
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#faf9fe]">
              {chatMessages.length === 0 && (
                <div className="text-center py-12 space-y-3">
                  <div className="w-12 h-12 rounded-2xl zella-gradient mx-auto flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-white" />
                  </div>
                  <div className="font-display font-bold text-base text-[#111322]">
                    Ask anything about your actual execution history
                  </div>
                  <p className="text-xs text-[#646880] max-w-md mx-auto">
                    Unlike a generic chatbot, Zella reads your trades, tags mistakes, adds rules to Progress Tracker, and drafts Notebook reviews directly.
                  </p>
                </div>
              )}

              {chatMessages.map((msg) => (
                <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs ${
                      msg.role === 'user'
                        ? 'bg-[#141026] text-white'
                        : 'bg-white border border-[#e7e5f2] text-[#111322] shadow-xs'
                    }`}
                  >
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {msg.toolCalls.map((tc, i) => (
                          <span
                            key={i}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                              tc.status === 'mutated'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-violet-50 text-violet-700 border border-violet-200'
                            }`}
                          >
                            {tc.status === 'mutated' ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Wrench className="w-2.5 h-2.5" />}
                            {tc.tool} · {tc.detail}
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.role === 'assistant' ? <MarkdownLite content={msg.content} /> : msg.content}
                    {msg.providerLabel && (
                      <div className="text-[10px] text-[#646880] mt-2 pt-1.5 border-t border-[#f0eef8]">
                        {msg.providerLabel}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#646880]">
                  <Sparkles className="w-4 h-4 text-[#6d3df5] animate-spin" />
                  Running journal analysis tools…
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt(input);
              }}
              className="p-3 border-t border-[#e7e5f2] bg-white flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Zella anything — or tell it to tag trades, add a rule, or write a review…"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#f6f5fb] border border-[#e7e5f2] text-xs outline-none focus:border-[#6d3df5]"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="px-4 py-2.5 rounded-xl zella-gradient text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </form>
          </div>

          <div className="xl:col-span-4 space-y-4">
            <div className="zella-card p-4 space-y-2">
              <div className="text-xs font-bold text-[#111322] mb-2">Quick Prompts &amp; Jobs</div>
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp}
                  onClick={() => sendPrompt(sp)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-[#faf9fe] border border-[#e7e5f2] hover:border-violet-300 hover:bg-violet-50 text-xs text-[#111322] transition cursor-pointer"
                >
                  {sp}
                </button>
              ))}
            </div>

            <div className="zella-card p-4">
              <div className="text-xs font-bold text-[#111322] mb-2">Available Write-Back Tools</div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                {['list_trades', 'get_strategy_stats', 'run_report', 'detect_revenge_trades', 'tag_trades', 'add_rule', 'create_note'].map((tool) => (
                  <span key={tool} className="px-2 py-1 rounded bg-violet-50 text-violet-700 border border-violet-200">
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Autonomous Agents */}
      {tab === 'agents' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {agents.map((ag) => (
              <div key={ag.id} className="zella-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full text-white"
                      style={{ background: ag.accentColor }}
                    >
                      {ag.code} · {ag.category}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ag.active}
                        onChange={() => toggleAgent(ag.id)}
                        className="accent-[#6d3df5]"
                      />
                      <span className={ag.active ? 'text-emerald-600' : 'text-slate-400'}>
                        {ag.active ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </label>
                  </div>
                  <h3 className="font-display font-bold text-base text-[#111322] flex items-center gap-2">
                    <Bot className="w-4 h-4" style={{ color: ag.accentColor }} />
                    {ag.name}
                  </h3>
                  <p className="text-xs text-[#646880] mt-1 leading-relaxed">{ag.description}</p>
                  <div className="mt-3 p-2.5 rounded-lg bg-[#faf9fe] border border-[#efedf7] text-[11px] text-[#111322]">
                    <span className="font-semibold text-[#646880]">Trigger:</span> {ag.trigger}
                    <br />
                    <span className="font-semibold text-[#646880]">Action:</span> {ag.action}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#f0eef8]">
                  <span className="text-[10px] font-mono text-[#646880]">
                    {ag.runsCount} runs
                  </span>
                  <button
                    onClick={() => runAgentNow(ag.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141026] hover:bg-[#2c2350] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Run Now
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Plain-English Custom Agent Builder */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form onSubmit={buildCustomAgent} className="lg:col-span-6 zella-card p-5 space-y-3">
              <div className="text-xs font-bold text-[#6d3df5] uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Custom Agent Builder (Plain English)
              </div>
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Agent name (e.g. Friday Afternoon Guard)"
                className="w-full px-3 py-2 rounded-lg border border-[#e7e5f2] text-xs"
              />
              <textarea
                rows={3}
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder='Describe rules in plain English, e.g.: "Whenever I enter a trade within 5 min of a loss, flag it as Revenge Trade and alert me."'
                className="w-full p-3 rounded-lg border border-[#e7e5f2] text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer">
                Deploy Custom Agent
              </button>
            </form>

            <div className="lg:col-span-6 zella-card p-5">
              <div className="text-xs font-bold text-[#111322] mb-3 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#6d3df5]" /> Live Agent Activity Log
              </div>
              <div className="space-y-2 max-h-[210px] overflow-y-auto">
                {agentLogs.map((log) => (
                  <div key={log.id} className="p-2.5 rounded-lg bg-[#faf9fe] border border-[#efedf7] text-xs flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 mr-2">
                        {log.agentCode}
                      </span>
                      <span>{log.summary}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#646880] shrink-0">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Daily Workflow */}
      {tab === 'workflow' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: '01',
              time: '6:30 – 9:15 AM ET',
              title: 'Pre-Market Plan (Start My Day)',
              desc: 'SA-01 scans your top symbols, summarizes bias, key levels, and writes your daily plan.',
              cta: 'Open Start My Day',
              action: () => setRoute('day-view'),
              color: '#277dff',
            },
            {
              step: '02',
              time: '9:30 AM – 4:00 PM ET',
              title: 'In-Session Monitoring',
              desc: 'Tracks your Progress Tracker rules in real time — flagging consecutive losses, oversizing & tilt.',
              cta: 'Open Progress Tracker',
              action: () => setRoute('progress'),
              color: '#6d3df5',
            },
            {
              step: '03',
              time: '4:15 PM ET',
              title: 'Post-Session Review',
              desc: 'SR-03 auto-tags every execution, compares plan vs. results, and sets tomorrow’s focus.',
              cta: 'Run Session Review',
              action: () => setRoute('day-view'),
              color: '#16a34a',
            },
          ].map((s) => (
            <div key={s.step} className="zella-card p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-2xl" style={{ color: s.color }}>{s.step}</span>
                  <span className="text-[10px] font-mono text-[#646880]">{s.time}</span>
                </div>
                <h3 className="font-display font-bold text-base text-[#111322] mt-3">{s.title}</h3>
                <p className="text-xs text-[#646880] mt-2 leading-relaxed">{s.desc}</p>
              </div>
              <button onClick={s.action} className="w-full py-2 rounded-lg bg-[#141026] hover:bg-[#2c2350] text-white text-xs font-semibold cursor-pointer">
                {s.cta} →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
