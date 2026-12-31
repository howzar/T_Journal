# ZellaJournal — AI Trading Journal (INR + DhanHQ v2)

An AI-powered trading journal and analytics web app inspired by TradeZella, built with **React + TypeScript + Vite + Tailwind CSS v4**, configured for **INR (`₹`)** and **DhanHQ v2 API** (`NSE_EQ`, `NSE_FNO`, `BSE_EQ`, `MCX_COMM`).

---

## Key Features

- **Dashboard** — Net P&L (`₹`), Win %, Profit Factor, Day Win %, Avg Win/Loss ratio, dynamic **Zella Score** radar chart, equity curve, daily P&L bars, monthly calendar with weekly totals, and recent trades.
- **Day View (Daily Journal)** — 3-stage coaching workflow (**Plan / Start My Day**, **Trade / In-Session Guardrails**, **Analyze / Post-Session Review**) with intraday cumulative P&L.
- **Trade View & Detail Drawer** — Searchable/sortable trade log, bulk tagging/playbook assignment, CSV export, execution chart with SL/TP markers, MAE/MFE, emotion/rating, and AI trade notes.
- **Reports Hub** — Overview (25+ metrics + drawdown curve), Days & Times (Day × Hour heatmap), Instruments, Playbook Setups, Tags & Mistakes, Hold Duration, MAE/MFE Scatter & R-Multiple Histogram, and a live **What-If Rule Simulator**.
- **Playbooks, Notebook, Progress Tracker & Replay/Backtest** — Rule checklists with expectancy metrics, markdown notebook with AI Drafts, automated daily discipline streaks, bar-by-bar Trade Replay, and plain-English **BT-04 Backtester**.
- **Zella AI & Autonomous Agents** — Context-aware chat copilot (`⌘K` / `Ctrl+K`) with write-back tools (`tag_trades`, `add_rule`, `create_note`, `list_trades`, `get_strategy_stats`, `run_report`, `detect_revenge_trades`), plus 5 agents (`SA-01` Sentiment, `AT-02` Auto-Tagger, `SR-03` Session Review, `BT-04` Backtester, `CA-05` Custom Agent Builder).
- **BYOK AI & Local MCP Server** — Built-in local statistical engine (free, no key needed) plus optional **Gemini**, **OpenAI**, **Anthropic**, or **custom OpenAI-compatible** API keys, and a standalone stdio MCP server (`mcp-server/zella-mcp.mjs`).
- **DhanHQ v2 Read-Only Sync** — Pulls today's Tradebook or historical date-range trades, matches `BUY`/`SELL` legs via **FIFO**, and sums exact Indian statutory charges (`brokerageCharges`, `stt`, `sebiTax`, `serviceTax`/GST, `exchangeTransactionCharges`, `stampDuty`).

---

## Quick Start (Windows PowerShell)

### One-Click Start (Easiest)
Double-click **`start-zellajournal.bat`** (after filling in `.env`). It automatically:
- Installs `node_modules` if missing
- Starts **`npm run dhan-proxy`** (`http://127.0.0.1:8787`) if not already running
- Starts **`npm run dev`** (`http://localhost:5173`) if not already running
- Opens **`http://localhost:5173/`** in your default browser

To stop both servers anytime, double-click **`stop-zellajournal.bat`**.

### Manual Start

### 1. Install Dependencies
```powershell
npm install
```

### 2. Configure Your Dhan `.env` File
Copy the template if you don't already have `.env`:
```powershell
Copy-Item .env.example .env
```

Get your credentials from **[web.dhan.co](https://web.dhan.co)**:
1. Log in to Dhan Web.
2. Go to **My Profile** → **DhanHQ Trading APIs** (click *Request Access* if first time, then refresh).
3. Click **Generate Access Token** (give it a name like `ZellaJournal`; leave Postback URL blank).
4. Paste both values into `.env`:
   ```env
   DHAN_PORT=8787
   DHAN_CLIENT_ID=your_dhan_client_id
   DHAN_ACCESS_TOKEN=your_24h_dhan_jwt_token
   ```

> **Note:** Dhan web JWT access tokens expire every **24 hours**. Generate a fresh token and update `.env` (then restart the proxy) when starting a new trading day.

### 3. Start the Dhan Read-Only Proxy Server (Terminal 1)
```powershell
npm run dhan-proxy
```
You should see:
```text
ZellaJournal DhanHQ v2 read-only proxy listening on http://127.0.0.1:8787
.env loaded: true | DHAN_CLIENT_ID: true | DHAN_ACCESS_TOKEN: true
```

### 4. Start the Web App (Terminal 2)
```powershell
npm run dev
```
Open **`http://localhost:5173/`** in your browser.

---

## Syncing Trades from Dhan

1. Go to **AI & MCP Sync** in the left sidebar → **DhanHQ v2 Live API Integration**.
2. Leave the **JWT Access Token** input blank (it automatically uses `.env` via the proxy).
3. Click **Test Fund Limit** to verify authentication — you should see your available balance in `₹`.
4. Choose **Sync Mode**:
   - **Trade History (Date Range)** — imports past trades via `/v2/trades/{from}/{to}/{page}` with exact charges.
   - **Today's Tradebook** — imports today's executed trades via `/v2/trades`.
5. Click **Sync Dhan Trades**.

You can also click the topbar **Sync** button or **+ Add Trade → Dhan API (Live)** from anywhere in the app.

### Automatic 30-Minute Sync (IST Market Hours)
Auto-sync is **enabled by default** and runs **once every 30 minutes between 9:30 AM and 4:00 PM IST (Monday–Friday)**:
- Slots: `09:30, 10:00, 10:30, 11:00, 11:30, 12:00, 12:30, 13:00, 13:30, 14:00, 14:30, 15:00, 15:30, 16:00 IST`.
- Keep both **`npm run dhan-proxy`** and the **browser tab** open during market hours.
- Repeated syncs are **automatically deduplicated** so trades are never imported twice.
- Toggle ON/OFF and view **Next / Last sync** under **AI & MCP Sync** (or check the compact `Dhan 30m` badge in the sidebar).

### No-Proxy Alternatives
- **Paste Dhan JSON**: Click *Paste Dhan JSON* in **AI & MCP Sync** to paste raw output from `/v2/trades`.
- **CSV Import**: Click **+ Add Trade → CSV Import** to upload a tradebook CSV.

---

## Security & Privacy

- **Strictly Read-Only Proxy**: `server/dhan-proxy.mjs` only allows `GET` requests to:
  - `/fundlimit`, `/orders`, `/trades`, `/trades/{from}/{to}/{page}`, `/positions`, `/holdings`
  - All `POST`/PUT/DELETE requests (order placement/modification) are blocked (`405`).
- **Protected by `.gitignore`**: `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `secrets.*`, `node_modules/`, `dist/`, `zellajournal-context.json`, `*trades*.csv`, and `*tradebook*.csv` are excluded from Git.
- **Health check without leaking secrets**:
  ```powershell
  Invoke-RestMethod http://127.0.0.1:8787/health
  ```
  Returns only booleans (`envLoaded`, `hasClientId`, `hasAccessToken`) — never your token value.

---

## Optional: Local MCP Server (Claude / Cursor / Antigravity)

1. In the app, go to **AI & MCP Sync → Export Live Context JSON** and save `zellajournal-context.json`.
2. Add the server snippet shown in that panel to your MCP client config, pointing to:
   ```text
   node mcp-server/zella-mcp.mjs ./zellajournal-context.json
   ```
3. Exposed tools: `get_journal_summary`, `get_strategy_stats`, `list_trades`, `run_report`.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server at `http://localhost:5173/` |
| `npm run dhan-proxy` | Start local read-only DhanHQ v2 proxy at `http://127.0.0.1:8787` |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |

---

## Troubleshooting

- **`Connection failed` / `Proxy offline`**: Make sure `npm run dhan-proxy` is running in a separate terminal and check `http://127.0.0.1:8787/health`.
- **`401 Missing Dhan access-token` or auth error**: Verify `DHAN_ACCESS_TOKEN` in `.env` is filled in and not expired (24h limit), then restart `npm run dhan-proxy`.
- **Port `8787` already in use**: Stop the old Node process or change `DHAN_PORT` in `.env` and update **Local Proxy URL** in **AI & MCP Sync**.
- **Want to clear old/test trades**: Use **AI & MCP Sync → Clear Non-Dhan Trades** (keeps real Dhan trades) or **Clear All Trades**.
- **Old `dist/` files still tracked in Git**: Run `git rm -r --cached dist` once if you'd like Git to ignore build outputs going forward.

---

## Project Structure

```text
├── server/
│   └── dhan-proxy.mjs        # Zero-dependency read-only DhanHQ v2 proxy + .env loader
├── mcp-server/
│   └── zella-mcp.mjs         # Zero-dependency stdio MCP server for AI clients
├── src/
│   ├── components/           # Sidebar, Topbar, AddTradeModal, TradeDetailDrawer, CopilotDrawer
│   ├── context/              # Global JournalContext (localStorage persistence, IST auto-sync)
│   ├── data/                 # Clean Dhan-only seed accounts, playbooks, rules, agents
│   ├── pages/                # Dashboard, Day View, Trades, Notebook, Reports, Playbooks, Replay, Progress, Zella AI, Integrations, Spaces
│   ├── utils/                # Analytics (INR en-IN), Dhan FIFO matcher, Zella AI engine
│   └── types.ts
├── .env.example              # Safe environment template
├── .gitignore                # Blocks .env, tokens, CSVs, and MCP context exports
└── package.json
```
