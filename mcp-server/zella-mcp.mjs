#!/usr/bin/env node
/**
 * ZellaJournal Local MCP Server (Zero-dependency stdio JSON-RPC)
 * Usage:
 *   node mcp-server/zella-mcp.mjs ./zellajournal-context.json
 *
 * Exposes tools:
 *   - list_trades
 *   - get_strategy_stats
 *   - run_report
 *   - get_journal_summary
 */
import fs from 'node:fs';
import readline from 'node:readline';

const dataFile = process.argv[2] || './zellajournal-context.json';

function loadContext() {
  if (!fs.existsSync(dataFile)) {
    return { summary: {}, playbooks: [], rules: [], trades: [] };
  }
  return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
}

const TOOLS = [
  {
    name: 'get_journal_summary',
    description: 'Return overall ZellaJournal KPIs, win rate, profit factor, Zella Score, and active discipline rules.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_strategy_stats',
    description: 'Return performance metrics broken down by playbook strategy.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_trades',
    description: 'List journaled trades filtered by optional symbol or side.',
    inputSchema: {
      type: 'object',
      properties: {
        symbol: { type: 'string' },
        side: { type: 'string', enum: ['LONG', 'SHORT'] },
        limit: { type: 'number' },
      },
    },
  },
  {
    name: 'run_report',
    description: 'Run an analytical report grouped by hour, weekday, or mistakes.',
    inputSchema: {
      type: 'object',
      properties: {
        group_by: { type: 'string', enum: ['hour', 'weekday', 'mistakes'] },
      },
      required: ['group_by'],
    },
  },
];

function handleTool(name, args = {}) {
  const ctx = loadContext();
  if (name === 'get_journal_summary') {
    return { exportedAt: ctx.exportedAt, summary: ctx.summary, activeRules: ctx.rules };
  }
  if (name === 'get_strategy_stats') {
    return { playbooks: ctx.playbooks };
  }
  if (name === 'list_trades') {
    let list = ctx.trades || [];
    if (args.symbol) list = list.filter((t) => t.symbol.toUpperCase() === args.symbol.toUpperCase());
    if (args.side) list = list.filter((t) => t.side === args.side);
    return { count: list.length, trades: list.slice(0, args.limit || 25) };
  }
  if (name === 'run_report') {
    const trades = ctx.trades || [];
    const buckets = new Map();
    const dows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (const t of trades) {
      if (args.group_by === 'hour') {
        const key = `${t.entryTime.slice(11, 13)}:00`;
        const cur = buckets.get(key) || { count: 0, netPnl: 0 };
        cur.count++; cur.netPnl += t.netPnl; buckets.set(key, cur);
      } else if (args.group_by === 'weekday') {
        const key = dows[new Date(t.entryTime).getUTCDay()];
        const cur = buckets.get(key) || { count: 0, netPnl: 0 };
        cur.count++; cur.netPnl += t.netPnl; buckets.set(key, cur);
      } else {
        for (const m of t.mistakes || []) {
          const cur = buckets.get(m) || { count: 0, netPnl: 0 };
          cur.count++; cur.netPnl += t.netPnl; buckets.set(m, cur);
        }
      }
    }
    return { group_by: args.group_by, rows: Object.fromEntries(buckets) };
  }
  throw new Error(`Unknown tool: ${name}`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const reply = (result) =>
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result }) + '\n');
  const fail = (code, message) =>
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, error: { code, message } }) + '\n');

  if (req.method === 'initialize') {
    reply({
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'zellajournal-mcp', version: '1.0.0' },
    });
  } else if (req.method === 'tools/list') {
    reply({ tools: TOOLS });
  } else if (req.method === 'tools/call') {
    try {
      const data = handleTool(req.params?.name, req.params?.arguments);
      reply({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
    } catch (e) {
      fail(-32000, e.message);
    }
  } else if (req.id !== undefined) {
    fail(-32601, `Method not found: ${req.method}`);
  }
});
