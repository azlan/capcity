import { PRODUCTS } from './data.js';
import { ensurePhase2State, companyEquity } from './state.js';
import type { GameState, Rival } from './state.js';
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
  }
}
