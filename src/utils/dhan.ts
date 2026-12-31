import { AssetClass, Trade } from '../types';

export interface DhanConfig {
  clientId: string;
  accessToken: string;
  proxyUrl: string;
  fromDate: string;
  toDate: string;
}

export interface DhanRawTrade {
  dhanClientId?: string;
  orderId?: string;
  exchangeOrderId?: string;
  exchangeTradeId?: string;
  transactionType: 'BUY' | 'SELL' | string;
  exchangeSegment?: string;
  productType?: string;
  orderType?: string;
  tradingSymbol?: string;
  customSymbol?: string;
  securityId?: string;
  tradedQuantity: number;
  tradedPrice: number;
  createTime?: string;
  updateTime?: string;
  exchangeTime?: string;
  brokerageCharges?: number;
  stt?: number;
  sebiTax?: number;
  serviceTax?: number;
  exchangeTransactionCharges?: number;
  stampDuty?: number;
}

export interface DhanFundLimit {
  dhanClientId?: string;
  availabelBalance?: number;
  availableBalance?: number;
  sodLimit?: number;
  collateralAmount?: number;
  utilizedAmount?: number;
  withdrawableBalance?: number;
}

const DHAN_CONFIG_KEY = 'zellajournal_dhan_config_v1';

export function loadDhanConfig(): DhanConfig {
  const today = new Date().toISOString().slice(0, 10);
  const thirtyAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const defaults: DhanConfig = {
    clientId: '',
    accessToken: '',
    proxyUrl: 'http://127.0.0.1:8787',
    fromDate: thirtyAgo,
    toDate: today,
  };
  try {
    const raw = localStorage.getItem(DHAN_CONFIG_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return defaults;
}

export function saveDhanConfig(cfg: DhanConfig) {
  try {
    localStorage.setItem(DHAN_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function sumDhanCharges(leg: DhanRawTrade): number {
  const total =
    Number(leg.brokerageCharges || 0) +
    Number(leg.stt || 0) +
    Number(leg.sebiTax || 0) +
    Number(leg.serviceTax || 0) +
    Number(leg.exchangeTransactionCharges || 0) +
    Number(leg.stampDuty || 0);
  return Math.round(total * 100) / 100;
}

function mapAssetClass(segment = '', symbol = ''): AssetClass {
  const seg = segment.toUpperCase();
  const sym = symbol.toUpperCase();
  if (seg.includes('FNO')) {
    if (sym.endsWith('CE') || sym.endsWith('PE') || sym.includes('CALL') || sym.includes('PUT')) {
      return 'options';
    }
    return 'futures';
  }
  if (seg.includes('COMM')) return 'futures';
  if (seg.includes('CURR')) return 'forex';
  return 'stocks';
}

function parseDhanTimestamp(leg: DhanRawTrade): string {
  const raw = leg.exchangeTime || leg.updateTime || leg.createTime;
  if (!raw) return new Date().toISOString();
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const parsed = Date.parse(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  return isNaN(parsed) ? new Date().toISOString() : new Date(parsed).toISOString();
}

/**
 * Matches Dhan BUY/SELL execution legs into completed ZellaJournal round-trip trades via FIFO,
 * summing exact Indian statutory charges (brokerage, STT, SEBI, GST, exchange txn, stamp duty).
 */
export function convertDhanLegsToTrades(
  rawLegs: DhanRawTrade[],
  accountId: string
): { trades: Trade[]; openLegsCount: number } {
  const sorted = [...rawLegs]
    .filter((l) => Number(l.tradedQuantity) > 0 && Number(l.tradedPrice) > 0)
    .sort((a, b) => parseDhanTimestamp(a).localeCompare(parseDhanTimestamp(b)));

  interface OpenLot {
    symbol: string;
    segment: string;
    productType: string;
    side: 'LONG' | 'SHORT';
    qtyRemaining: number;
    entryPrice: number;
    entryTime: string;
    feesRemaining: number;
  }

  const queues = new Map<string, OpenLot[]>();
  const trades: Trade[] = [];
  let seq = 1;

  for (const leg of sorted) {
    const symbol = (leg.customSymbol || leg.tradingSymbol || leg.securityId || 'UNKNOWN').trim();
    const segment = leg.exchangeSegment || 'NSE_EQ';
    const key = `${symbol}::${segment}`;
    const txSide: 'LONG' | 'SHORT' =
      String(leg.transactionType).toUpperCase().startsWith('B') ? 'LONG' : 'SHORT';
    let qty = Number(leg.tradedQuantity);
    const price = Number(leg.tradedPrice);
    const time = parseDhanTimestamp(leg);
    const legFees = sumDhanCharges(leg);
    const feePerUnit = qty > 0 ? legFees / qty : 0;

    const queue = queues.get(key) || [];
    while (qty > 0 && queue.length > 0 && queue[0].side !== txSide) {
      const lot = queue[0];
      const matched = Math.min(qty, lot.qtyRemaining);
      const entryFeeShare =
        lot.qtyRemaining > 0 ? (lot.feesRemaining * matched) / lot.qtyRemaining : 0;
      const exitFeeShare = feePerUnit * matched;
      const totalFees = Math.round((entryFeeShare + exitFeeShare) * 100) / 100;

      const grossPnl =
        Math.round(
          (lot.side === 'LONG' ? price - lot.entryPrice : lot.entryPrice - price) * matched * 100
        ) / 100;
      const netPnl = Math.round((grossPnl - totalFees) * 100) / 100;
      const riskAmount = Math.max(
        50,
        Math.round(Math.max(Math.abs(lot.entryPrice * matched * 0.01), Math.abs(netPnl) * 0.7) * 100) /
          100
      );

      trades.push({
        id: `dhan-${leg.exchangeTradeId || leg.orderId || Date.now()}-${seq++}`,
        accountId,
        symbol,
        assetClass: mapAssetClass(segment, symbol),
        side: lot.side,
        qty: matched,
        entryPrice: lot.entryPrice,
        exitPrice: price,
        stopLoss:
          Math.round((lot.side === 'LONG' ? lot.entryPrice * 0.99 : lot.entryPrice * 1.01) * 100) /
          100,
        takeProfit:
          Math.round((lot.side === 'LONG' ? lot.entryPrice * 1.02 : lot.entryPrice * 0.98) * 100) /
          100,
        entryTime: lot.entryTime,
        exitTime: time,
        fees: totalFees,
        grossPnl,
        netPnl,
        riskAmount,
        rMultiple: Math.round((netPnl / riskAmount) * 100) / 100,
        mae: Math.round((netPnl >= 0 ? riskAmount * 0.25 : Math.abs(netPnl) * 1.1) * 100) / 100,
        mfe: Math.round((netPnl >= 0 ? Math.abs(grossPnl) * 1.2 : riskAmount * 0.35) * 100) / 100,
        playbookId: null,
        tags: ['DhanHQ', segment, leg.productType || 'INTRADAY'].filter(Boolean),
        mistakes: [],
        emotion: 'Focused',
        rating: netPnl >= 0 ? 4 : 3,
        notes: `Imported from DhanHQ v2 (${segment} · ${leg.productType || 'INTRADAY'}). Total charges incl. STT/GST/Brokerage: ${totalFees.toFixed(2)}.`,
        autoTagged: false,
        multiplier: 1,
      });

      lot.qtyRemaining -= matched;
      lot.feesRemaining -= entryFeeShare;
      qty -= matched;
      if (lot.qtyRemaining <= 0.0001) queue.shift();
    }

    if (qty > 0.0001) {
      queue.push({
        symbol,
        segment,
        productType: leg.productType || 'INTRADAY',
        side: txSide,
        qtyRemaining: qty,
        entryPrice: price,
        entryTime: time,
        feesRemaining: feePerUnit * qty,
      });
    }
    queues.set(key, queue);
  }

  let openLegsCount = 0;
  for (const q of queues.values()) openLegsCount += q.length;
  return { trades, openLegsCount };
}

function buildHeaders(cfg: DhanConfig) {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'access-token': cfg.accessToken.trim(),
  };
  if (cfg.clientId.trim()) h['client-id'] = cfg.clientId.trim();
  return h;
}

export async function testDhanConnection(cfg: DhanConfig): Promise<DhanFundLimit> {
  const base = cfg.proxyUrl.replace(/\/$/, '');
  const res = await fetch(`${base}/dhan/fundlimit`, { headers: buildHeaders(cfg) });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || data?.errorMessage || `HTTP ${res.status}`);
  return data as DhanFundLimit;
}

export async function fetchDhanTrades(
  cfg: DhanConfig,
  mode: 'today' | 'history'
): Promise<DhanRawTrade[]> {
  const base = cfg.proxyUrl.replace(/\/$/, '');
  if (mode === 'today') {
    const res = await fetch(`${base}/dhan/trades`, { headers: buildHeaders(cfg) });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || data?.errorMessage || `HTTP ${res.status}`);
    return Array.isArray(data) ? data : data?.data || [];
  }

  // Paginate DhanHQ v2 Trade History endpoint: /v2/trades/{from}/{to}/{page}
  const all: DhanRawTrade[] = [];
  for (let page = 0; page < 10; page++) {
    const url = `${base}/dhan/trades/${cfg.fromDate}/${cfg.toDate}/${page}`;
    const res = await fetch(url, { headers: buildHeaders(cfg) });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || data?.errorMessage || `HTTP ${res.status}`);
    const chunk: DhanRawTrade[] = Array.isArray(data) ? data : data?.data || [];
    if (chunk.length === 0) break;
    all.push(...chunk);
    if (chunk.length < 50) break;
  }
  return all;
}
