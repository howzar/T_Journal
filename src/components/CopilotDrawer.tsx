import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Send,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { askZellaAI } from '../utils/zellaAI';
import { MarkdownLite } from './MarkdownLite';

const QUICK_PROMPTS = [
  'What if I only traded my top 2 setups?',
  'Why do I keep losing on Fridays?',
  'What mistakes are costing me the most money?',
  'Tag every oversized loss as Overconfident',
  'Add rule: No VWAP Fade before 10:00 ET',
  'Write a weekly recap note to my Notebook',
];

export const CopilotDrawer: React.FC = () => {
  const {
    showCopilotDrawer,
    setShowCopilotDrawer,
    chatMessages,
    pushChatMessage,
    clearChat,
    filteredTrades,
    trades,
    playbooks,
    rules,
    aiSettings,
    addRule,
    tagTradesBulk,
    addNote,
    setRoute,
  } = useJournal();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, loading, showCopilotDrawer]);

  if (!showCopilotDrawer) return null;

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
        {
          trades: filteredTrades,
          allTrades: trades,
          playbooks,
          rules,
          settings: aiSettings,
        },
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0b0a18]/40 backdrop-blur-[1px]">
      <div className="flex-1" onClick={() => setShowCopilotDrawer(false)} />
      <aside className="w-full max-w-[460px] bg-white h-full shadow-2xl border-l border-[#e7e5f2] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#141026] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg zella-gradient flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-display font-bold text-sm leading-tight">Ask Zella AI</div>
              <div className="text-[11px] text-purple-200/80">
                Grounded in {filteredTrades.length} trades ·{' '}
                {aiSettings.provider === 'local' ? 'Local Engine' : aiSettings.provider.toUpperCase()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setShowCopilotDrawer(false);
                setRoute('zella-ai');
              }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              Full Hub
            </button>
            <button
              onClick={clearChat}
              title="Clear chat"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowCopilotDrawer(false)}
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#faf9fe]">
          {chatMessages.length === 0 && (
            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-xl bg-white border border-[#e7e5f2] text-xs text-[#646880] leading-relaxed">
                <div className="font-semibold text-[#111322] mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#6d3df5]" />
                  I already know your trades, playbooks &amp; rules.
                </div>
                Ask a question or give me a job — I can **tag trades**, **add rules** to Progress Tracker, and **write Notebook recaps** directly.
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#646880] px-1">
                  Try asking
                </div>
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    onClick={() => sendPrompt(qp)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-white border border-[#e7e5f2] hover:border-violet-300 hover:bg-violet-50/60 text-xs font-medium text-[#111322] transition cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          )}

          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs ${
                  msg.role === 'user'
                    ? 'bg-[#141026] text-white rounded-br-sm'
                    : 'bg-white border border-[#e7e5f2] text-[#111322] rounded-bl-sm shadow-xs'
                }`}
              >
                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {msg.toolCalls.map((tc, idx) => (
                      <span
                        key={idx}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                          tc.status === 'mutated'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-violet-50 text-violet-700 border border-violet-200'
                        }`}
                      >
                        {tc.status === 'mutated' ? (
                          <CheckCircle2 className="w-2.5 h-2.5" />
                        ) : (
                          <Wrench className="w-2.5 h-2.5" />
                        )}
                        {tc.tool} · {tc.detail}
                      </span>
                    ))}
                  </div>
                )}
                {msg.role === 'assistant' ? (
                  <MarkdownLite content={msg.content} />
                ) : (
                  <p className="leading-relaxed">{msg.content}</p>
                )}
                {msg.providerLabel && (
                  <div className="text-[10px] text-[#646880] mt-2 pt-1.5 border-t border-[#f0eef8]">
                    {msg.providerLabel}
                  </div>
                )}
              </div>
              {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {msg.suggestedActions.map((sa) => (
                    <button
                      key={sa.label}
                      onClick={() => sendPrompt(sa.prompt)}
                      className="text-[10px] font-semibold px-2 py-1 rounded-full bg-violet-50 text-[#6d3df5] border border-violet-200 hover:bg-violet-100 cursor-pointer"
                    >
                      {sa.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#646880] px-2">
              <Sparkles className="w-3.5 h-3.5 text-[#6d3df5] animate-spin" />
              Analyzing your trades…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-3 bg-white border-t border-[#e7e5f2] flex items-center gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Zella anything about your trades…"
            className="flex-1 px-3 py-2 rounded-xl bg-[#f6f5fb] border border-[#e7e5f2] text-xs outline-none focus:border-[#6d3df5]"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="p-2.5 rounded-xl zella-gradient text-white disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
};
