import { PRODUCTS } from './data.js';
import { ensurePhase2State, companyEquity, initGlobalCompany, IPO_CANDIDATES } from './state.js';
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
export const GLOBAL_TRADE_FEE = 0.002; // 0.2% broker commission on buys and sells
export function globalOwnedPct(c: GlobalCompany): number { return c.sharesOut ? (c.sharesOwned / c.sharesOut) * 100 : 0; }
export function globalAcquireCost(s: GameState, companyId: string): number {
  const c = s.globalMarket.companies.find(v => v.id === companyId);
  if (!c || c.acquired || c.delisted) return Infinity;
  return Math.max(0, c.sharesOut - c.sharesOwned) * c.price * (c.bidPremium || 1.15);
}
function findGlobalCompany(s: GameState, companyId: string): GlobalCompany | null {
  return s.globalMarket.companies.find(v => v.id === companyId) || null;
}
function executeGlobalShares(s: GameState, c: GlobalCompany, shares: number, side: 'buy' | 'sell'): ActionResult {
  if (c.delisted) return { ok: false, reason: c.name + ' has been delisted' };
  if (c.acquired) return { ok: false, reason: c.name + ' is your subsidiary — it no longer trades' };
  shares = Math.floor(shares || 0);
  if (shares < 1) return { ok: false, reason: 'Enter at least 1 share' };
  if (side === 'buy') {
    const floatShares = Math.max(0, c.sharesOut - c.sharesOwned);
    shares = Math.min(shares, floatShares);
    if (shares < 1) return { ok: false, reason: 'All shares already owned' };
    const cost = shares * c.price * (1 + GLOBAL_TRADE_FEE);
    if (s.cash < cost) return { ok: false, reason: 'Not enough cash (needs $' + Math.round(cost).toLocaleString() + ' incl. fee)' };
    s.cash -= cost; c.sharesOwned += shares; c.costBasis += cost;
    const pct = globalOwnedPct(c);
    return { ok: true, message: '🌍 Bought ' + shares.toLocaleString() + ' ' + c.ticker + ' @ $' + c.price.toFixed(2) + ' ($' + Math.round(cost).toLocaleString() + ' incl. 0.2% fee). You own ' + pct.toFixed(1) + '%' + (pct >= 50 ? ' — ACQUISITION UNLOCKED! 🚩' : '.') };
  }
  shares = Math.min(shares, c.sharesOwned);
  if (shares < 1) return { ok: false, reason: 'No shares to sell' };
  const proceeds = shares * c.price * (1 - GLOBAL_TRADE_FEE);
  const basisPart = c.sharesOwned > 0 ? c.costBasis * (shares / c.sharesOwned) : 0;
  c.sharesOwned -= shares; c.costBasis = Math.max(0, c.costBasis - basisPart); s.cash += proceeds;
  const pnl = proceeds - basisPart;
  return { ok: true, message: '💰 Sold ' + shares.toLocaleString() + ' ' + c.ticker + ' @ $' + c.price.toFixed(2) + ' for $' + Math.round(proceeds).toLocaleString() + ' incl. fee (' + (pnl >= 0 ? '+' : '') + '$' + Math.round(pnl).toLocaleString() + ' P&L).' };
}
export function tradeGlobalShares(s: GameState, companyId: string, shares: number, side: string): ActionResult {
  ensurePhase2State(s);
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  return executeGlobalShares(s, c, shares, side === 'buy' ? 'buy' : 'sell');
}
export function tradeGlobalStock(s: GameState, companyId: string, amountUSD: number, side: string): ActionResult {
  ensurePhase2State(s);
  if (!(amountUSD > 0)) return { ok: false, reason: 'Pick an amount' };
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.delisted) return { ok: false, reason: c.name + ' has been delisted' };
  if (c.acquired) return { ok: false, reason: c.name + ' is your subsidiary — it no longer trades' };
  const shares = Math.floor(amountUSD / c.price);
  return executeGlobalShares(s, c, shares, side === 'buy' ? 'buy' : 'sell');
}
/** Buy shares worth `pct` percent of the company's total shares outstanding (capped by remaining float and cash). */
export function buyGlobalPercent(s: GameState, companyId: string, pct: number): ActionResult {
  ensurePhase2State(s);
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.delisted) return { ok: false, reason: c.name + ' has been delisted' };
  if (c.acquired) return { ok: false, reason: c.name + ' is your subsidiary — it no longer trades' };
  if (!(pct > 0)) return { ok: false, reason: 'Pick a percentage above 0' };
  const floatShares = Math.max(0, c.sharesOut - c.sharesOwned);
  let shares = Math.min(Math.round((c.sharesOut * pct) / 100), floatShares);
  if (shares < 1) return { ok: false, reason: floatShares < 1 ? 'All shares already owned' : 'Order too small' };
  const unitCost = c.price * (1 + GLOBAL_TRADE_FEE);
  const affordable = Math.floor(Math.max(0, s.cash) / Math.max(0.01, unitCost));
  if (shares > affordable) shares = affordable;
  if (shares < 1) return { ok: false, reason: 'Not enough cash to buy that much' };
  return executeGlobalShares(s, c, shares, 'buy');
}
export function shortGlobalShares(s: GameState, companyId: string, shares: number): ActionResult {
  ensurePhase2State(s);
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.delisted) return { ok: false, reason: c.name + ' has been delisted' };
  if (c.acquired) return { ok: false, reason: 'Cannot short your own subsidiary' };
  shares = Math.floor(shares || 0);
  if (shares < 1) return { ok: false, reason: 'Enter at least 1 share' };
  const maxShort = Math.floor(c.sharesOut * 0.5 - c.shortShares);
  if (shares > maxShort) return { ok: false, reason: 'Borrow limit reached (' + Math.max(0, maxShort).toLocaleString() + ' shares available to short)' };
  const proceeds = shares * c.price * (1 - GLOBAL_TRADE_FEE);
  s.cash += proceeds; c.shortShares += shares; c.shortProceeds += proceeds;
  return { ok: true, message: '🐻 Shorted ' + shares.toLocaleString() + ' ' + c.ticker + ' @ $' + c.price.toFixed(2) + ' (+$' + Math.round(proceeds).toLocaleString() + ' cash after fee).' };
}
export function coverGlobalShares(s: GameState, companyId: string, shares: number): ActionResult {
  ensurePhase2State(s);
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  shares = Math.floor(shares || 0);
  if (shares < 1) return { ok: false, reason: 'Enter at least 1 share' };
  shares = Math.min(shares, c.shortShares);
  if (shares < 1) return { ok: false, reason: 'No short position to cover' };
  const cost = shares * c.price * (1 + GLOBAL_TRADE_FEE);
  if (s.cash < cost) return { ok: false, reason: 'Not enough cash to buy back shares ($' + Math.round(cost).toLocaleString() + ')' };
  const basisPart = c.shortShares > 0 ? c.shortProceeds * (shares / c.shortShares) : 0;
  s.cash -= cost; c.shortShares -= shares; c.shortProceeds = Math.max(0, c.shortProceeds - basisPart);
  const pnl = basisPart - cost;
  return { ok: true, message: '🐻 Covered ' + shares.toLocaleString() + ' ' + c.ticker + ' @ $' + c.price.toFixed(2) + ' (' + (pnl >= 0 ? '+' : '') + '$' + Math.round(pnl).toLocaleString() + ' P&L).' };
}
let orderSeq = 1;
export function placeGlobalOrder(s: GameState, companyId: string, side: string, type: string, shares: number, trigger: number): ActionResult {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.delisted) return { ok: false, reason: c.name + ' has been delisted' };
  if (c.acquired) return { ok: false, reason: 'Your subsidiary no longer trades' };
  if (side !== 'buy' && side !== 'sell') return { ok: false, reason: 'Invalid side' };
  if (type !== 'limit' && type !== 'stop') return { ok: false, reason: 'Invalid order type' };
  shares = Math.floor(shares || 0);
  if (shares < 1) return { ok: false, reason: 'Enter at least 1 share' };
  if (!(trigger > 0)) return { ok: false, reason: 'Enter a trigger price' };
  if (gm.orders.length >= 24) return { ok: false, reason: 'Too many open orders (max 24)' };
  if (side === 'sell' && shares > c.sharesOwned) return { ok: false, reason: 'You only own ' + c.sharesOwned.toLocaleString() + ' shares' };
  if (side === 'buy' && shares > c.sharesOut - c.sharesOwned) return { ok: false, reason: 'Not enough free float' };
  gm.orders.push({ id: 'o' + Date.now().toString(36) + '_' + (orderSeq++), companyId, side: side as 'buy' | 'sell', type: type as 'limit' | 'stop', shares, trigger: Math.round(trigger * 100) / 100, placedDay: s.day });
  const label = type === 'limit' ? (side === 'buy' ? 'Limit buy' : 'Limit sell') : (side === 'buy' ? 'Stop buy' : 'Stop sell');
  return { ok: true, message: '📋 ' + label + ' placed: ' + shares.toLocaleString() + ' ' + c.ticker + ' @ trigger $' + trigger.toFixed(2) };
}
export function cancelGlobalOrder(s: GameState, orderId: string): ActionResult {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const i = gm.orders.findIndex(o => o.id === orderId);
  if (i < 0) return { ok: false, reason: 'Order not found' };
  const o = gm.orders.splice(i, 1)[0];
  return { ok: true, message: '📋 Order cancelled (' + o.shares.toLocaleString() + ' shares)' };
}
function processGlobalOrders(s: GameState): void {
  const gm = s.globalMarket;
  if (!gm.orders || !gm.orders.length) return;
  const keep: typeof gm.orders = [];
  for (const o of gm.orders) {
    const c = findGlobalCompany(s, o.companyId);
    if (!c || c.acquired || c.delisted) continue;
    const triggers = o.side === 'buy'
      ? (o.type === 'limit' ? c.price <= o.trigger : c.price >= o.trigger)
      : (o.type === 'limit' ? c.price >= o.trigger : c.price <= o.trigger);
    if (!triggers) { keep.push(o); continue; }
    const res = executeGlobalShares(s, c, o.shares, o.side);
    if (res.ok) s.notices.push({ text: '✅ ' + (o.type === 'limit' ? 'Limit' : 'Stop') + ' ' + o.side + ' order filled: ' + res.message, kind: 'good' });
    else s.notices.push({ text: '⚠️ Order cancelled (' + c.ticker + '): ' + res.reason, kind: 'bad' });
  }
  gm.orders = keep;
}
export function globalLongValue(s: GameState): number {
  return s.globalMarket.companies.reduce((a, c) => a + (!c.acquired && !c.delisted ? c.sharesOwned * c.price : 0), 0);
}
export function marginCapacity(s: GameState): number {
  return Math.max(0, Math.floor(globalLongValue(s) * 0.5 - (s.globalMarket.marginLoan || 0)));
}
export function borrowMargin(s: GameState, amountUSD: number): ActionResult {
  ensurePhase2State(s);
  if (!(amountUSD > 0)) return { ok: false, reason: 'Pick an amount' };
  const cap = marginCapacity(s);
  const amt = Math.min(amountUSD, cap);
  if (amt < 1) return { ok: false, reason: 'No margin capacity — buy stocks first (you can borrow up to 50% of your stock portfolio value)' };
  s.cash += amt; s.globalMarket.marginLoan += amt;
  return { ok: true, message: '🏦 Borrowed $' + Math.round(amt).toLocaleString() + ' on margin (8%/yr). Margin loan: $' + Math.round(s.globalMarket.marginLoan).toLocaleString() + '.' };
}
export function repayMargin(s: GameState, amountUSD: number): ActionResult {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  if (!(gm.marginLoan > 0)) return { ok: false, reason: 'No margin loan to repay' };
  const pay = Math.min(amountUSD > 0 ? amountUSD : gm.marginLoan, gm.marginLoan, Math.max(0, s.cash));
  if (pay < 1) return { ok: false, reason: 'Not enough cash to repay' };
  s.cash -= pay; gm.marginLoan -= pay;
  if (gm.marginLoan < 0.01) gm.marginLoan = 0;
  return { ok: true, message: '🏦 Repaid $' + Math.round(pay).toLocaleString() + ' margin. Loan left: $' + Math.round(gm.marginLoan).toLocaleString() + '.' };
}
function checkMarginCalls(s: GameState): void {
  const gm = s.globalMarket;
  if (!(gm.marginLoan > 0)) return;
  if (gm.marginLoan <= globalLongValue(s) * 0.65) return;
  let soldShares = 0;
  const sorted = gm.companies.filter(c => !c.acquired && !c.delisted && c.sharesOwned > 0).sort((a, b) => b.sharesOwned * b.price - a.sharesOwned * a.price);
  for (const c of sorted) {
    if (gm.marginLoan <= 0 || gm.marginLoan <= globalLongValue(s) * 0.4) break;
    const shares = c.sharesOwned;
    const proceeds = shares * c.price * (1 - GLOBAL_TRADE_FEE);
    c.sharesOwned = 0; c.costBasis = 0; s.cash += proceeds; soldShares += shares;
    const repay = Math.min(gm.marginLoan, Math.max(0, s.cash));
    s.cash -= repay; gm.marginLoan -= repay;
  }
  if (gm.marginLoan > globalLongValue(s) * 0.65) {
    const repay = Math.min(gm.marginLoan, Math.max(0, s.cash));
    s.cash -= repay; gm.marginLoan -= repay;
  }
  if (gm.marginLoan < 0.01) gm.marginLoan = 0;
  gm.marginCalls = (gm.marginCalls || 0) + 1;
  s.notices.push({ text: '🚨 MARGIN CALL! Broker liquidated ' + soldShares.toLocaleString() + ' shares to cover your margin loan. Loan left: $' + Math.round(gm.marginLoan).toLocaleString() + '.', kind: 'bad' });
}
function runEarningsReport(s: GameState, c: GlobalCompany): void {
  const prevEps = c.eps;
  const surprise = (Math.random() - 0.42) * 0.42; // roughly -17.6% .. +24.4% per quarter
  c.eps = Math.max(0.05, Math.round(prevEps * (1 + surprise) * 100) / 100);
  c.nextEarningsDay = s.day + 90;
  const fair = Math.max(1, c.eps * c.peTarget);
  if (!c.acquired) {
    const oldPrice = c.price;
    c.fairValue = fair;
    c.price = Math.max(1, c.price + (fair - c.price) * 0.5);
    c.momentum += ((c.price - oldPrice) / Math.max(1, oldPrice)) * 0.4;
  }
  const pct = ((c.eps - prevEps) / Math.max(0.01, prevEps)) * 100;
  const good = pct >= 0;
  pushGlobalNews(s, good ? 'good' : 'bad', '📊 Earnings: ' + c.name + ' reports EPS $' + c.eps.toFixed(2) + ' vs $' + prevEps.toFixed(2) + ' (' + (good ? '+' : '') + pct.toFixed(1) + '% ' + (good ? 'beat' : 'miss') + ').', c.id);
}
export function triggerIPO(s: GameState): boolean {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  if ((gm.ipoCount || 0) >= IPO_CANDIDATES.length) return false;
  const def = IPO_CANDIDATES[gm.ipoCount];
  gm.ipoCount++;
  if (gm.companies.some(c => c.id === def.id)) return false;
  const c = initGlobalCompany(def, gm.companies.length);
  c.ipoDay = s.day;
  c.prevPrice = Math.round(c.price * 100) / 100;
  c.price = Math.round(c.price * 1.12 * 100) / 100; // first-day pop
  c.fairValue = c.prevPrice;
  c.momentum = 0.15;
  c.history = [c.prevPrice, c.price];
  c.nextEarningsDay = s.day + 30 + ((gm.companies.length * 9) % 50);
  gm.companies.push(c);
  pushGlobalNews(s, 'good', '🔔 IPO: ' + c.name + ' (' + c.ticker + ') lists on the exchange at $' + c.price.toFixed(2) + ' — first-day pop +12%!', c.id);
  s.notices.push({ text: '🔔 New listing: ' + c.emoji + ' ' + c.name + ' (' + c.ticker + ') IPO at $' + c.price.toFixed(2) + '.', kind: 'info' });
  return true;
}
export function triggerBankruptcy(s: GameState, companyId?: string): boolean {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const candidates = gm.companies.filter(c => !c.acquired && !c.delisted);
  if (!candidates.length) return false;
  const weakest = (v: GlobalCompany): number => v.price / Math.max(0.01, v.eps * v.peTarget);
  const c = companyId ? candidates.find(v => v.id === companyId) : candidates.reduce((worst, v) => (weakest(v) < weakest(worst) ? v : worst), candidates[0]);
  if (!c) return false;
  c.delisted = true; c.prevPrice = c.price; c.price = 0; c.fairValue = 0; c.momentum = 0;
  c.sharesOwned = 0; c.costBasis = 0; c.shortShares = 0; c.shortProceeds = 0; c.history.push(0);
  gm.orders = gm.orders.filter(o => o.companyId !== c.id);
  pushGlobalNews(s, 'bad', '💀 ' + c.name + ' (' + c.ticker + ') files for bankruptcy — shares delisted, investors wiped out.', c.id);
  s.notices.push({ text: '💀 ' + c.name + ' has gone bankrupt — its shares are now worthless.', kind: 'bad' });
  return true;
}
export function acquireGlobalCompany(s: GameState, companyId: string): ActionResult {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (c.delisted) return { ok: false, reason: c.name + ' has been delisted' };
  if (c.acquired) return { ok: false, reason: 'Already your subsidiary' };
  if (globalOwnedPct(c) < 50) return { ok: false, reason: 'You need 50%+ of ' + c.name + ' first (you own ' + globalOwnedPct(c).toFixed(1) + '%)' };
  const cost = globalAcquireCost(s, companyId);
  if (s.cash < cost) return { ok: false, reason: 'Buyout premium is $' + Math.round(cost).toLocaleString() + ' — not enough cash' };
  if (!c.rejectedOnce && Math.random() < 0.35) { // competing bidder / board resistance
    c.rejectedOnce = true;
    c.bidPremium = Math.max(1.30, (c.bidPremium || 1.15) + 0.15);
    c.price = Math.round(c.price * 1.06 * 100) / 100;
    c.fairValue = Math.round(c.fairValue * 1.03 * 100) / 100;
    const newCost = globalAcquireCost(s, companyId);
    pushGlobalNews(s, 'bad', '⚔️ ' + c.name + ' board rejects your opening bid — a rival bidder emerged and the asking premium was raised.', c.id);
    s.notices.push({ text: '⚔️ ' + c.name + ' rejected your bid — rival bidder emerged! Premium raised to ' + Math.round((c.bidPremium - 1) * 100) + '%. Try again.', kind: 'bad' });
    return { ok: false, reason: 'Board rejected your bid — a rival bidder emerged! New buyout cost is $' + Math.round(newCost).toLocaleString() + '. Try again.' };
  }
  s.cash -= cost;
  c.costBasis += cost;
  c.sharesOwned = c.sharesOut; c.acquired = true;
  c.shortShares = 0; c.shortProceeds = 0; // settle any shorts on the buyout
  gm.orders = gm.orders.filter(o => o.companyId !== c.id);
  pushGlobalNews(s, 'good', '🌍 ' + c.name + ' (' + c.country + ') acquired by CapCity Corp — now a wholly-owned subsidiary.', c.id);
  s.notices.push({ text: '🌍 OVERSEAS ACQUISITION! ' + c.name + ' (' + c.country + ') is now your wholly-owned subsidiary, earning ~$' + Math.round(c.baseProfit).toLocaleString() + '/day.', kind: 'good' });
  return { ok: true, message: '🌍 Acquired ' + c.name + ' — subsidiary earning ~$' + Math.round(c.baseProfit).toLocaleString() + '/day.' };
}
/** Sell part or all of an acquired subsidiary back onto the stock exchange. */
export function divestGlobalCompany(s: GameState, companyId: string, pct: number): ActionResult {
  ensurePhase2State(s);
  const gm = s.globalMarket;
  const c = findGlobalCompany(s, companyId);
  if (!c) return { ok: false, reason: 'Unknown company' };
  if (!c.acquired) return { ok: false, reason: 'Not a subsidiary — use normal sell orders' };
  pct = Math.max(0, Math.min(100, pct || 0));
  if (pct <= 0) return { ok: false, reason: 'Pick a percentage above 0' };
  // company spins back out onto the exchange; you hold its shares like any other stock
  c.acquired = false;
  c.sharesOwned = c.sharesOut;
  c.costBasis = Math.max(c.costBasis, c.sharesOut * c.price);
  let shares = pct >= 99.99 ? c.sharesOut : Math.max(1, Math.round((c.sharesOut * pct) / 100));
  shares = Math.min(shares, c.sharesOwned);
  const gross = shares * c.price;
  const proceeds = gross * (1 - GLOBAL_TRADE_FEE);
  const basisPart = c.sharesOwned > 0 ? c.costBasis * (shares / c.sharesOwned) : 0;
  c.sharesOwned -= shares;
  c.costBasis = c.sharesOwned > 0 ? Math.max(0, c.costBasis - basisPart) : 0;
  s.cash += proceeds;
  // large block sales move the price down a little
  if (c.sharesOwned > 0) {
    const impact = 1 - 0.10 * (pct / 100);
    c.price = Math.round(c.price * impact * 100) / 100;
    c.fairValue = Math.max(1, c.fairValue * (1 - 0.03 * pct / 100));
  }
  c.momentum -= 0.02 * (pct / 100);
  const leftPct = c.sharesOut ? (c.sharesOwned / c.sharesOut) * 100 : 0;
  const msg = '💸 Sold ' + (pct >= 99.99 ? '100%' : pct + '%') + ' of ' + c.name + ' for $' + Math.round(proceeds).toLocaleString() + ' (after 0.2% fee). ' +
    (c.sharesOwned === 0 ? 'It is now independent and fully tradable again.' : 'You keep ' + leftPct.toFixed(1) + '% — it trades on the exchange again.') +
    ' Daily subsidiary income stops.';
  pushGlobalNews(s, 'info', '💸 CapCity Corp divests ' + (pct >= 99.99 ? 'all of ' : pct + '% of ') + c.name + '.', c.id);
  s.notices.push({ text: msg, kind: 'good' });
  return { ok: true, message: msg };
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
  const active = gm.companies.filter(c => !c.acquired && !c.delisted);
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
    if (!c || c.delisted) continue;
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
    if (c.delisted || c.sector !== sector) return;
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
  // quarterly earnings reports (staggered)
  gm.companies.forEach(c => {
    if (!c.delisted && s.day >= c.nextEarningsDay) runEarningsReport(s, c);
  });
  gm.companies.forEach(c => {
    if (c.delisted) { c.prevPrice = 0; return; }
    const old = c.price;
    c.prevPrice = old;
    const fundamental = Math.max(1, c.eps * c.peTarget);
    // fair value: anchored to fundamentals (EPS × P/E) with noise and momentum
    c.fairValue = Math.max(1, c.fairValue + (fundamental - c.fairValue) * 0.012 + c.fairValue * (Math.random() - 0.5) * c.volatility * 0.45);
    c.momentum = c.momentum * 0.9 + (Math.random() - 0.5) * c.volatility;
    const w = c.sharesOut * old;
    if (c.acquired) {
      s.cash += c.baseProfit;
      gm.subsidiaryIncomeTotal += c.baseProfit;
      c.price = c.price + (c.fairValue - c.price) * 0.08;
      c.history.push(Math.round(c.price * 100) / 100);
      if (c.history.length > 180) c.history.shift();
    } else {
      c.price += (c.fairValue - c.price) * 0.03;
      c.price *= 1 + c.momentum + gm.sentiment * 0.35 + (Math.random() - 0.5) * c.volatility;
      c.price = Math.max(1, Math.min(c.fairValue * 5, c.price));
      weightedChange += ((c.price - old) / Math.max(1, old)) * w; totalWeight += w;
      c.history.push(Math.round(c.price * 100) / 100);
      if (c.history.length > 180) c.history.shift();
    }
  });
  gm.prevIndex = gm.index;
  gm.index = Math.max(100, gm.index * (1 + (totalWeight > 0 ? weightedChange / totalWeight : 0)));
  if (s.day % 30 === 0) {
    let div = 0;
    gm.companies.forEach(c => { if (!c.acquired && !c.delisted && c.sharesOwned) div += c.sharesOwned * c.price * c.dividendYield / 12; });
    if (div > 0) {
      s.cash += div; gm.totalDividends += div;
      if (div > 50000) s.notices.push({ text: '💵 Global dividends received: +$' + Math.round(div).toLocaleString() + ' from your overseas shareholdings.', kind: 'good' });
    }
  }
  processGlobalOrders(s);
  // margin loan interest (8%/yr, capitalised daily) + margin calls
  if (gm.marginLoan > 0) {
    const interest = gm.marginLoan * 0.08 / 365;
    gm.marginLoan += interest;
    gm.marginInterestTotal += interest;
    checkMarginCalls(s);
  }
  resolveGlobalRumors(s);
  if (Math.random() < 0.30) triggerCompanyNews(s); // fresh company headline or rumor most days
  if (Math.random() < 0.0012) triggerIPO(s); // occasional new listing
  if (s.day > 120 && Math.random() < 0.0005) triggerBankruptcy(s); // weak company delisting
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
