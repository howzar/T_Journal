import React, { useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { NotebookNote } from '../types';
import { computePlaybookStats, formatCurrency, formatPct } from '../utils/analytics';
import { MarkdownLite } from '../components/MarkdownLite';

const FOLDERS: Array<'ALL' | NotebookNote['folder']> = [
  'ALL',
  'Pre-Market Plans',
  'Session Reviews',
  'Weekly Recaps',
  'Strategy Research',
  'Trade Notes',
];

export const NotebookPage: React.FC = () => {
  const { notes, addNote, updateNote, deleteNote, filteredTrades, playbooks, stats } = useJournal();
  const [folder, setFolder] = useState<'ALL' | NotebookNote['folder']>('ALL');
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(notes[0]?.id ?? '');
  const [mode, setMode] = useState<'edit' | 'preview'>('preview');

  const visible = useMemo(() => {
    const q = query.toLowerCase();
    return notes.filter((n) => {
      if (folder !== 'ALL' && n.folder !== folder) return false;
      if (q && !`${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [notes, folder, query]);

  const activeNote = notes.find((n) => n.id === activeId) ?? visible[0] ?? null;

  const createBlank = () => {
    const created = addNote({
      title: 'Untitled Trading Note',
      folder: folder === 'ALL' ? 'Session Reviews' : folder,
      tags: ['journal'],
      content: '## Observations\n\n- \n\n## Next Session Plan\n- ',
    });
    setActiveId(created.id);
    setMode('edit');
  };

  const draftWithAI = () => {
    const pbSorted = computePlaybookStats(filteredTrades, playbooks).sort(
      (a, b) => b.stats.netPnl - a.stats.netPnl
    );
    const best = pbSorted[0];
    const worst = pbSorted[pbSorted.length - 1];
    const created = addNote({
      title: `AI Weekly Recap (${new Date().toISOString().slice(0, 10)})`,
      folder: 'Weekly Recaps',
      tags: ['ai-generated', 'weekly-recap'],
      aiGenerated: true,
      content: `## Performance Summary (${stats.totalTrades} Trades)\n- **Net P&L:** ${formatCurrency(stats.netPnl, false, true)}\n- **Win Rate:** ${formatPct(stats.winRate)} | **Profit Factor:** ${stats.profitFactor.toFixed(2)}\n- **Zella Score:** ${stats.zellaScore.toFixed(2)}\n\n## What Worked\n- **${best?.playbook.name ?? 'Top Setup'}** produced **${formatCurrency(best?.stats.netPnl ?? 0, false, true)}** (${formatPct(best?.stats.winRate ?? 0)} WR).\n\n## What Leaked\n- **${worst?.playbook.name ?? 'Worst Setup'}** cost **${formatCurrency(worst?.stats.netPnl ?? 0, false, true)}**.\n\n## Focus Rules for Next Week\n1. Double down on A+ setups and skip counter-trend fades before 10:00 ET.\n2. Keep risk constant after large green sessions.`,
    });
    setActiveId(created.id);
    setMode('preview');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-120px)]">
      {/* Folders & List */}
      <div className="lg:col-span-4 zella-card p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={createBlank}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg zella-gradient text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Note
          </button>
          <button
            onClick={draftWithAI}
            className="flex items-center gap-1 px-3 py-2 rounded-lg bg-[#141026] text-white text-xs font-semibold hover:bg-[#2c2350] cursor-pointer"
            title="Auto-generate weekly recap from real trade stats"
          >
            <Sparkles className="w-3.5 h-3.5 text-pink-400" /> AI Draft
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#646880] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes…"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#e7e5f2] bg-[#faf9fe] text-xs outline-none focus:border-[#6d3df5]"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {FOLDERS.map((f) => (
            <button
              key={f}
              onClick={() => setFolder(f)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                folder === f
                  ? 'bg-violet-100 text-[#6d3df5]'
                  : 'bg-[#f6f5fb] text-[#646880] hover:text-[#111322]'
              }`}
            >
              {f === 'ALL' ? 'All' : f.split(' ')[0]}
            </button>
          ))}
        </div>

        <div className="space-y-1.5 overflow-y-auto flex-1">
          {visible.map((n) => (
            <button
              key={n.id}
              onClick={() => setActiveId(n.id)}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                activeNote?.id === n.id
                  ? 'bg-violet-50 border-violet-300'
                  : 'bg-white border-[#efedf7] hover:bg-[#faf9fe]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-xs text-[#111322] line-clamp-1">{n.title}</div>
                {n.aiGenerated && <Sparkles className="w-3 h-3 text-[#6d3df5] shrink-0 mt-0.5" />}
              </div>
              <div className="text-[10px] text-[#646880] mt-1 flex items-center justify-between">
                <span>{n.folder}</span>
                <span>{n.updatedAt.slice(0, 10)}</span>
              </div>
            </button>
          ))}
          {visible.length === 0 && (
            <div className="text-center py-8 text-xs text-[#646880]">No notes found.</div>
          )}
        </div>
      </div>

      {/* Editor / Preview */}
      <div className="lg:col-span-8 zella-card p-5 flex flex-col">
        {activeNote ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e7e5f2]">
              <input
                value={activeNote.title}
                onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                className="flex-1 min-w-[200px] font-display font-bold text-lg text-[#111322] bg-transparent outline-none"
              />
              <div className="flex items-center gap-2">
                <select
                  value={activeNote.folder}
                  onChange={(e) =>
                    updateNote(activeNote.id, {
                      folder: e.target.value as NotebookNote['folder'],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg border border-[#e7e5f2] text-xs bg-white"
                >
                  {FOLDERS.filter((f) => f !== 'ALL').map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <div className="flex bg-[#f6f5fb] rounded-lg p-0.5 border border-[#e7e5f2]">
                  <button
                    onClick={() => setMode('preview')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      mode === 'preview' ? 'bg-white text-[#6d3df5] shadow-xs' : 'text-[#646880]'
                    }`}
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => setMode('edit')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      mode === 'edit' ? 'bg-white text-[#6d3df5] shadow-xs' : 'text-[#646880]'
                    }`}
                  >
                    Edit
                  </button>
                </div>
                <button
                  onClick={() => deleteNote(activeNote.id)}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 py-4">
              {mode === 'edit' ? (
                <textarea
                  value={activeNote.content}
                  onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                  className="w-full h-full min-h-[380px] p-3 rounded-xl border border-[#e7e5f2] font-mono text-xs leading-relaxed outline-none focus:border-[#6d3df5]"
                />
              ) : (
                <div className="p-2 text-sm text-[#111322]">
                  <MarkdownLite content={activeNote.content} />
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-[#646880] gap-2">
            <FileText className="w-8 h-8 opacity-40" />
            <p className="text-xs">Select or create a note to start writing.</p>
          </div>
        )}
      </div>
    </div>
  );
};
