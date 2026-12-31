#!/usr/bin/env node
/**
 * ZellaJournal — Local Read-Only DhanHQ v2 Proxy
 * Zero external dependencies. Runs strictly on 127.0.0.1:8787 so browser CORS
 * does not block Dhan API calls and only read-only journaling endpoints are exposed.
 *
 * Usage:
 *   node server/dhan-proxy.mjs
 *
 * Optional environment variables:
 *   DHAN_PORT=8787
 *   DHAN_ACCESS_TOKEN=<your-jwt-token>
 *   DHAN_CLIENT_ID=<your-client-id>
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Zero-dependency .env loader (reads project root .env without overriding explicit env vars)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

const PORT = Number(process.env.DHAN_PORT || 8787);
const HOST = '127.0.0.1';
const DHAN_BASE = 'https://api.dhan.co/v2';

// Strictly read-only allowlist (no order placement/modification)
const ALLOWED_PATTERNS = [
  /^\/fundlimit$/,
  /^\/orders$/,
  /^\/trades$/,
  /^\/trades\/\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}\/\d+$/,
  /^\/positions$/,
  /^\/holdings$/,
];

function setCors(req, res) {
  const origin = req.headers.origin || '';
  if (
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin === ''
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin || 'http://localhost:5173');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, access-token, client-id');
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Read-only proxy: only GET requests are permitted.' });
    return;
  }

  const parsed = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  if (parsed.pathname === '/health') {
    sendJson(res, 200, {
      ok: true,
      service: 'zellajournal-dhan-proxy',
      base: DHAN_BASE,
      envLoaded: fs.existsSync(envPath),
      hasClientId: Boolean((process.env.DHAN_CLIENT_ID || '').trim()),
      hasAccessToken: Boolean((process.env.DHAN_ACCESS_TOKEN || '').trim()),
    });
    return;
  }

  const dhanPath = parsed.pathname.replace(/^\/dhan/, '');
  if (!ALLOWED_PATTERNS.some((re) => re.test(dhanPath))) {
    sendJson(res, 403, {
      error: `Blocked endpoint: ${dhanPath}. Only read-only journaling endpoints are allowed.`,
    });
    return;
  }

  const accessToken = String(req.headers['access-token'] || process.env.DHAN_ACCESS_TOKEN || '').trim();
  const clientId = String(req.headers['client-id'] || process.env.DHAN_CLIENT_ID || '').trim();

  if (!accessToken) {
    sendJson(res, 401, {
      error: 'Missing Dhan access-token header. Provide your 24h JWT token from Dhan Web → Trading & Data APIs.',
    });
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'access-token': accessToken,
  };
  if (clientId) headers['client-id'] = clientId;

  try {
    const upstream = await fetch(`${DHAN_BASE}${dhanPath}`, { method: 'GET', headers });
    const text = await upstream.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
    sendJson(res, upstream.status, payload);
  } catch (err) {
    sendJson(res, 502, {
      error: 'Failed to reach api.dhan.co/v2',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ZellaJournal DhanHQ v2 read-only proxy listening on http://${HOST}:${PORT}`);
  console.log(
    `.env loaded: ${fs.existsSync(envPath)} | DHAN_CLIENT_ID: ${Boolean((process.env.DHAN_CLIENT_ID || '').trim())} | DHAN_ACCESS_TOKEN: ${Boolean((process.env.DHAN_ACCESS_TOKEN || '').trim())}`
  );
  console.log('Allowed endpoints: /dhan/fundlimit, /dhan/trades, /dhan/trades/:from/:to/:page, /dhan/positions, /dhan/holdings, /dhan/orders');
});
