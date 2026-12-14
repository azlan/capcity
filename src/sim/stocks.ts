import { PRODUCTS } from './data.js';
import { ensurePhase2State, companyEquity } from './state.js';
import type { GameState, Rival, GlobalCompany, GlobalNewsItem } from './state.js';
import type { ActionResult } from './build.js';

export function rivalOwnedPct(r: Rival): number { return r.sharesOut ? (r.sharesOwned / r.sharesOut) * 100 : 0; }
export function takeoverCost(s: GameState, rivalId: string): number {
  const r = s.rivals.find(v => v.id === rivalId);
  if (!r || r.takenOver) return Infinity;
  return Math.max(0, r.sharesOut - r.sharesOwned) * r.price * 1.2;
}
export function tradeStock(s: GameState, corpId: string, amountUSD: number, side: string): ActionResult {
  ensurePhase2State(s);
  if (!(amountUSD > 0)) return { ok: false, reason: 'Pick an amount' };
  if (corpId === 'player') {
    const ps = s.playerStock;
    if (side === 'buy') { // buyback: retire shares from the public float only (never your own holding)
      const floatShares = Math.max(0, ps.sharesOut - ps.ownedShares);
      const shares = Math.min(Math.floor(amountUSD / ps.price), floatShares, Math.max(0, Math.floor(ps.sharesOut * 0.6)));
      if (shares < 10) return { ok: false, reason: floatShares < 10 ? 'No public shares to buy back — issue shares first' : 'Buyback too small' };
      const cost = shares * ps.price;
      if (s.cash < cost) return { ok: false, reason: 'Not enough cash' };
      s.cash -= cost; ps.sharesOut -= shares; // no artificial pump: daily repricing to book value handles price
      return { ok: true, message: '↩️ Bought back ' + shares.toLocaleString() + ' shares. Your ownership rises to ' + Math.round(ps.ownedShares / ps.sharesOut * 100) + '%.' };
    }
    const shares = Math.min(Math.floor(amountUSD / ps.price), ps.ownedShares);
    if (shares < 10) return { ok: false, reason: 'You own too few shares to sell that much' };
    ps.ownedShares -= shares; s.cash += shares * ps.price; ps.price *= 0.99;
    const pct = ps.ownedShares / ps.sharesOut * 100;
    return { ok: true, message: '💰 Sold ' + shares.toLocaleString() + ' of your own shares. You now own ' + Math.round(pct) + '%' + (pct < 55 ? ' — below 55% rivals could outvote you!' : '.') };
  }
  const r = s.rivals.find(v => v.id === corpId);
  if (!r || r.takenOver) return { ok: false, reason: 'That company no longer exists' };
  if (side === 'buy') {
    const floatShares = Math.max(0, r.sharesOut - r.sharesOwned);
    const shares = Math.min(Math.floor(amountUSD / r.price), floatShares);
    if (shares < 10) return { ok: false, reason: floatShares < 10 ? 'All shares already owned' : 'Order too small' };
    const cost = shares * r.price;
    if (s.cash < cost) return { ok: false, reason: 'Not enough cash' };
    s.cash -= cost; r.sharesOwned += shares; // no artificial pump (would allow buy/sell flip profit loops)
    const pct = rivalOwnedPct(r);
    return { ok: true, message: '📈 Bought ' + shares.toLocaleString() + ' shares of ' + r.name + '. You own ' + pct.toFixed(1) + '%' + (pct >= 50 ? ' — TAKEOVER UNLOCKED! 🚨' : '.') };
  }
  const shares = Math.min(r.sharesOwned, Math.floor(amountUSD / r.price));
  if (shares < 1) return { ok: false, reason: 'No shares to sell' };
  r.sharesOwned -= shares; s.cash += shares * r.price; r.price *= 0.995;
  return { ok: true, message: '💰 Sold shares in ' + r.name + ' for $' + Math.round(shares * r.price).toLocaleString() + '.' };
}
export function issueShares(s: GameState, amountUSD: number): ActionResult {
  ensurePhase2State(s);
  const ps = s.playerStock;
  const shares = Math.floor((amountUSD || 1000000) / ps.price);
  if (shares < 10) return { ok: false, reason: 'Share price too low' };
  ps.sharesOut += shares; s.cash += shares * ps.price; // issued at book price: founder equity unchanged (dilution offsets cash in)
  return { ok: true, message: '🆕 Issued ' + shares.toLocaleString() + ' new shares (+$' + Math.round(shares * ps.price).toLocaleString() + '). Your ownership: ' + Math.round(ps.ownedShares / ps.sharesOut * 100) + '%.' };
}
export function takeoverRival(s: GameState, rivalId: string): ActionResult {
  ensurePhase2State(s);
  const r = s.rivals.find(v => v.id === rivalId);
  if (!r || r.takenOver) return { ok: false, reason: 'Already gone' };
  if (rivalOwnedPct(r) < 50) return { ok: false, reason: 'You need 50%+ of ' + r.name + ' first (you own ' + rivalOwnedPct(r).toFixed(1) + '%)' };
  const cost = takeoverCost(s, rivalId);
  if (s.cash < cost) return { ok: false, reason: 'Buyout premium is $' + Math.round(cost).toLocaleString() + ' — not enough cash' };
  const liquidation = r.sharesOut * r.price * 0.30;
  s.cash += liquidation - cost;
  r.takenOver = true; r.sharesOwned = 0; r.facilities = []; // liquidated: its land plots are free again
  PRODUCTS.forEach(p => { s.brand[p.id].awareness = Math.min(100, s.brand[p.id].awareness + 8); });
  s.notices.push({ text: '🚨 HOSTILE TAKEOVER COMPLETE! ' + r.name + ' is yours. Competitor eliminated, assets liquidated (+$' + Math.round(liquidation).toLocaleString() + ' after buyout costs), their brands now boost yours.', kind: 'good' });
  return { ok: true };
}
// ---------- Global stock exchange (overseas companies) ----------
export function globalOwnedPct(c: GlobalCompany): number { return c.sharesOut ? (c.sharesOwned / c.sharesOut) * 100 : 0; }
export function globalAcquireCost(s: GameState, companyId: string): number {
  const c = s.globalMarket.companies.find(v => v.id === companyId);
  if (!c || c.acquired) return Infinity;
  return Math.max(0, c.sharesOut - c.sharesOwned) * c.price * 1.15;
}
export function tradeGlobalStock(s: GameState, companyId: string, amountUSD: number, side: string): ActionResult {
  ensurePhase2State(s);
  if (!(amountUSD > 0)) return { ok: false, reason: 'Pick an amount' };
  const c = s.globalMarket.companies.find(v => v.id === companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.acquired) return { ok: false, reason: c.name + ' is your subsidiary — it no longer trades' };
  if (side === 'buy') {
    const floatShares = Math.max(0, c.sharesOut - c.sharesOwned);
    const shares = Math.min(Math.floor(amountUSD / c.price), floatShares);
    if (shares < 1) return { ok: false, reason: floatShares < 1 ? 'All shares already owned' : 'Order too small' };
    const cost = shares * c.price;
    if (s.cash < cost) return { ok: false, reason: 'Not enough cash' };
    s.cash -= cost; c.sharesOwned += shares; c.costBasis += cost;
    const pct = globalOwnedPct(c);
    return { ok: true, message: '🌍 Bought ' + shares.toLocaleString() + ' shares of ' + c.name + ' (' + c.ticker + '). You own ' + pct.toFixed(1) + '%' + (pct >= 50 ? ' — ACQUISITION UNLOCKED! 🚩' : '.') };
  }
  const shares = Math.min(c.sharesOwned, Math.floor(amountUSD / c.price));
  if (shares < 1) return { ok: false, reason: 'No shares to sell' };
  const proceeds = shares * c.price;
  const basisPart = c.sharesOwned > 0 ? c.costBasis * (shares / c.sharesOwned) : 0;
  c.sharesOwned -= shares; c.costBasis = Math.max(0, c.costBasis - basisPart); s.cash += proceeds;
  const pnl = proceeds - basisPart;
  return { ok: true, message: '💰 Sold ' + shares.toLocaleString() + ' ' + c.ticker + ' shares for $' + Math.round(proceeds).toLocaleString() + ' (' + (pnl >= 0 ? '+' : '') + '$' + Math.round(pnl).toLocaleString() + ' P&L).' };
}
export function acquireGlobalCompany(s: GameState, companyId: string): ActionResult {
  ensurePhase2State(s);
  const c = s.globalMarket.companies.find(v => v.id === companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.acquired) return { ok: false, reason: 'Already your subsidiary' };
  if (globalOwnedPct(c) < 50) return { ok: false, reason: 'You need 50%+ of ' + c.name + ' first (you own ' + globalOwnedPct(c).toFixed(1) + '%)' };
  const cost = globalAcquireCost(s, companyId);
  if (s.cash < cost) return { ok: false, reason: 'Buyout premium is $' + Math.round(cost).toLocaleString() + ' — not enough cash' };
  s.cash -= cost;
  c.costBasis += cost;
  c.sharesOwned = c.sharesOut; c.acquired = true;
  s.notices.push({ text: '🌍 OVERSEAS ACQUISITION! ' + c.name + ' (' + c.country + ') is now your wholly-owned subsidiary, earning ~$' + Math.round(c.baseProfit).toLocaleString() + '/day.', kind: 'good' });
  return { ok: true, message: '🌍 Acquired ' + c.name + ' — subsidiary earning ~$' + Math.round(c.baseProfit).toLocaleString() + '/day.' };
}
let newsSeq = 1;
function pushGlobalNews(s: GameState, kind: GlobalNewsItem['kind'], text: string, companyId?: string): void {
  const gm = s.globalMarket;
  gm.news.unshift({ id: 'n' + (newsSeq++), day: s.day, kind, text, companyId });
  if (gm.news.length > 30) gm.news.length = 30;
}
const GOOD_NEWS = [
  'quarterly earnings beat forecasts', 'lands a major supply contract', 'unveils a new product line',
  'raises its dividend outlook', 'announces a share buyback programme', 'receives an analyst upgrade',
  'opens a new plant overseas', 'beats revenue expectations',
];
const BAD_NEWS = [
  'quarterly earnings miss forecasts', 'recalls a flagship product', 'CEO steps down abruptly',
  'faces a regulatory probe', 'loses a key supply contract', 'receives an analyst downgrade',
  'hit by rising input costs', 'issues a profit warning',
];
const BULL_RUMORS = ['rumored takeover approach from a rival', 'rumored blockbuster contract win', 'rumored buyout interest from private equity', 'rumored stake-building by an activist fund'];
const BEAR_RUMORS = ['rumored accounting investigation', 'rumored loss of a key customer', 'rumored profit warning', 'rumored leadership turmoil'];
/** Publish a company-specific headline or rumor. kind defaults to random news/rumor. */
export function triggerCompanyNews(s: GameState, forceKind?: 'news' | 'rumor'): void {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const active = gm.companies.filter(c => !c.acquired);
  if (!active.length) return;
  const c = active[Math.floor(Math.random() * active.length)];
  const kind = forceKind || (Math.random() < 0.45 ? 'rumor' : 'news');
  if (kind === 'news') {
    const good = Math.random() < 0.52;
    const text = c.name + ' ' + (good ? GOOD_NEWS[Math.floor(Math.random() * GOOD_NEWS.length)] : BAD_NEWS[Math.floor(Math.random() * BAD_NEWS.length)]) + '.';
    const move = (good ? 1 : -1) * (0.09 + Math.random() * 0.10);
    c.fairValue = Math.max(1, c.fairValue * (1 + move));
    c.price = Math.max(1, c.price * (1 + move * 0.65));
    c.momentum += move * 1.3;
    pushGlobalNews(s, good ? 'good' : 'bad', text, c.id);
    return;
  }
  // rumor: initial modest move, resolves in 2-4 days as confirmed or denied
  const bullish = Math.random() < 0.5;
  const dir = bullish ? 1 : -1;
  const label = (bullish ? BULL_RUMORS : BEAR_RUMORS)[Math.floor(Math.random() * (bullish ? BULL_RUMORS.length : BEAR_RUMORS.length))];
  const impact = 0.07 + Math.random() * 0.07;
  const confirm = Math.random() < 0.5;
  const resolveDay = s.day + 2 + Math.floor(Math.random() * 3);
  c.price = Math.max(1, c.price * (1 + dir * impact * 0.65));
  c.momentum += dir * impact * 1.1;
  gm.rumors.push({ id: 'r' + (newsSeq++), companyId: c.id, direction: dir, impact, resolveDay, confirm, label });
  pushGlobalNews(s, 'rumor', '💬 Rumor: ' + c.name + ' — ' + label + '. Traders are watching closely…', c.id);
}
function resolveGlobalRumors(s: GameState): void {
  const gm = s.globalMarket;
  if (!gm.rumors || !gm.rumors.length) return;
  const remaining: typeof gm.rumors = [];
  for (const r of gm.rumors) {
    if (s.day < r.resolveDay) { remaining.push(r); continue; }
    const c = gm.companies.find(v => v.id === r.companyId);
    if (!c) continue;
    if (r.confirm) {
      c.fairValue = Math.max(1, c.fairValue * (1 + r.direction * r.impact));
      if (!c.acquired) c.price = Math.max(1, c.price * (1 + r.direction * r.impact * 0.85));
      c.momentum += r.direction * r.impact * 1.4;
      pushGlobalNews(s, 'confirm', '✅ Confirmed: ' + c.name + ' — ' + r.label + '. Shares ' + (r.direction > 0 ? 'jump' : 'slide') + ' on the news.', c.id);
    } else {
      // denied: unwind the initial rumor move
      if (!c.acquired) c.price = Math.max(1, c.price * (1 - r.direction * r.impact * 0.75));
      c.momentum -= r.direction * r.impact * 1.2;
      pushGlobalNews(s, 'deny', '❌ Denied: ' + c.name + ' dismisses talk of "' + r.label + '". Shares snap back.', c.id);
    }
  }
  gm.rumors = remaining;
}
export function triggerMarketShock(s: GameState): void {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const sectors = [...new Set(gm.companies.map(c => c.sector))];
  const sector = sectors[Math.floor(Math.random() * sectors.length)];
  const up = Math.random() < 0.55;
  const move = up ? 0.10 + Math.random() * 0.12 : -(0.08 + Math.random() * 0.12);
  gm.companies.forEach(c => {
    if (c.sector !== sector) return;
    c.fairValue = Math.max(1, c.fairValue * (1 + move));
    if (!c.acquired) c.price = Math.max(1, c.price * (1 + move * 0.8));
    c.momentum += move * 2;
  });
  gm.sentiment += up ? 0.05 : -0.06;
  s.notices.push({ text: '📊 Global markets: ' + sector + ' stocks ' + (up ? 'rallied' : 'slumped') + ' (' + (move > 0 ? '+' : '') + Math.round(move * 100) + '% outlook)' + (up ? ' — rally in progress!' : ' — sell-off underway!'), kind: up ? 'good' : 'bad' });
  gm.news.unshift({ id: 'n' + (newsSeq++), day: s.day, kind: up ? 'good' : 'bad', text: '📊 ' + sector + ' sector ' + (up ? 'rallies' : 'slumps') + ' (' + (move > 0 ? '+' : '') + Math.round(move * 100) + '% outlook) after global news.' });
  if (gm.news.length > 30) gm.news.length = 30;
}
export function updateGlobalMarket(s: GameState): void {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  let weightedChange = 0, totalWeight = 0;
  gm.sentiment = gm.sentiment * 0.94 + (Math.random() - 0.5) * 0.025;
  gm.companies.forEach(c => {
    const old = c.price;
    c.prevPrice = old;
    c.fairValue = Math.max(1, c.fairValue * (1 + (Math.random() - 0.5) * c.volatility * 0.7));
    c.momentum = c.momentum * 0.9 + (Math.random() - 0.5) * c.volatility;
    const w = c.sharesOut * old;
    if (c.acquired) {
      s.cash += c.baseProfit;
      gm.subsidiaryIncomeTotal += c.baseProfit;
      c.price = c.price + (c.fairValue - c.price) * 0.08;
    } else {
      c.price += (c.fairValue - c.price) * 0.03;
      c.price *= 1 + c.momentum + gm.sentiment * 0.35 + (Math.random() - 0.5) * c.volatility;
      c.price = Math.max(1, Math.min(c.fairValue * 5, c.price));
      weightedChange += ((c.price - old) / Math.max(1, old)) * w; totalWeight += w;
    }
    c.history.push(Math.round(c.price * 100) / 100);
    if (c.history.length > 24) c.history.shift();
  });
  gm.prevIndex = gm.index;
  gm.index = Math.max(100, gm.index * (1 + (totalWeight > 0 ? weightedChange / totalWeight : 0)));
  if (s.day % 30 === 0) {
    let div = 0;
    gm.companies.forEach(c => { if (!c.acquired && c.sharesOwned) div += c.sharesOwned * c.price * c.dividendYield / 12; });
    if (div > 0) {
      s.cash += div; gm.totalDividends += div;
      if (div > 50000) s.notices.push({ text: '💵 Global dividends received: +$' + Math.round(div).toLocaleString() + ' from your overseas shareholdings.', kind: 'good' });
    }
  }
  resolveGlobalRumors(s);
  if (Math.random() < 0.30) triggerCompanyNews(s); // fresh company headline or rumor most days
}

export function updateStocks(s: GameState): void {
  ensurePhase2State(s);
  const ps = s.playerStock;
  ps.prevPrice = ps.price;
  const target = Math.max(0.5, companyEquity(s) / Math.max(1000, ps.sharesOut));
  ps.price += (target - ps.price) * 0.18;
  ps.price *= 1 + (Math.random() - 0.5) * 0.03 + Math.max(-0.02, Math.min(0.02, (s.stats.lastDayProfit || 0) / 400000));
  ps.price = Math.max(0.5, ps.price); // no cap: price anchors to companyEquity/sharesOut, so market cap tracks real equity at any scale
  s.rivals.forEach(r => {
    if (r.takenOver) return;
    r.prevPrice = r.price;
    r.sentiment += (1 - r.sentiment) * 0.03;
    const rivalBook = ((r.cash || 0) + (r.facilities || []).length * 800000) / Math.max(1000, r.sharesOut);
    r.price += (rivalBook - r.price) * 0.03; // anchored drift toward book value (was an unanchored random walk with a $400 cap)
    r.price *= (1 + (Math.random() - 0.49) * 0.03) * (r.sentiment > 1.05 ? 1.002 : 1);
    r.price = Math.max(0.8, r.price);
  });
  if (s.day % 30 === 0) { // monthly dividends from rival holdings
    let div = 0;
    s.rivals.forEach(r => { if (!r.takenOver) div += r.sharesOwned * r.price * 0.004; });
    if (div > 50000) { s.cash += div; s.notices.push({ text: '💵 Dividends received: +$' + Math.round(div).toLocaleString() + ' from your rival shareholdings.', kind: 'good' }); }
    else if (div > 0) s.cash += div;
  }
  updateGlobalMarket(s);
}
