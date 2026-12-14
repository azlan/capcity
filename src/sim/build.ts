import { ALL_BUILD, UPGRADES, RESERVABLE, CITIES, P, LOAN_AMOUNT } from './data.js';
import { trafficAt, landPrice, landBuyoutPrice } from './geo.js';
import type { GameState, Facility } from './state.js';
import { facilityValue, upgradeCost, addToPool, nextId, ensurePhase2State, seedRivalCity } from './state.js';

// ---------- Building ----------
export interface ActionResult { ok: boolean; reason?: string; message?: string; facility?: Facility }
export function buildFacility(s: GameState, optIndex: number, x: number, y: number, cityId?: number): ActionResult {
  cityId = cityId || 0;
  const opt = ALL_BUILD[optIndex];
  if (!opt) return { ok: false, reason: 'Unknown building' };
  const ownedIdx = (s.ownedLand || []).findIndex(o => (o.cityId || 0) === cityId && o.x === x && o.y === y);
  const neutralIdx = (s.neutrals || []).findIndex(n => (n.cityId || 0) === cityId && n.x === x && n.y === y);
  const landCost = ownedIdx >= 0 ? 0 : neutralIdx >= 0 ? landBuyoutPrice(x, y, cityId) : landPrice(x, y, cityId);
  const totalCost = opt.cost + landCost;
  if (s.cash < totalCost) return { ok: false, reason: 'Not enough cash ($' + Math.round(totalCost).toLocaleString() + ' needed incl. $' + Math.round(landCost).toLocaleString() + ' land)' };
  if (s.facilities.some(f => f.x === x && f.y === y && (f.cityId || 0) === cityId) ||
      (s.rivals || []).some(r => (r.facilities || []).some(f => (f.cityId || 0) === cityId && f.x === x && f.y === y))) return { ok: false, reason: 'Plot occupied' };
  if (cityId >= (s.citiesUnlocked || 1)) return { ok: false, reason: 'City locked — unlock it from the city tabs first' };
  s.cash -= totalCost;
  if (ownedIdx >= 0) s.ownedLand.splice(ownedIdx, 1);
  if (neutralIdx >= 0) s.neutrals.splice(neutralIdx, 1);
  const f = {
    id: nextId(), kind: opt.kind, type: opt.type, productId: opt.product,
    x, y, cityId, builtDay: s.day, ageDays: 0, traffic: opt.kind === 'store' ? trafficAt(x, y, cityId) : 1,
    up: { capacity: 0, quality: 0, advertising: 0, automation: 0 },
    buyMarket: true,          // factories/stores may buy from wholesale market
    price: opt.product ? P[opt.product].refPrice : 0, landPaid: landCost,
    stockQty: 0, stockCost: opt.product ? P[opt.product].wholesale : 0, stockQuality: 60,
    reserve: opt.product ? (RESERVABLE[opt.product] ?? null) : null,
    producedTotal: 0, soldTotal: 0, profitTotal: 0,
    lastProduced: 0, lastSold: 0, lastProfit: 0, lastBoughtMarket: 0, lastRent: 0, lastMediaRevenue: 0,
    stockoutDays: 0,
  };
  s.facilities.push(f);
  return { ok: true, facility: f };
}
export function buyUpgrade(s: GameState, facilityId: string, key: string): ActionResult {
  const f = s.facilities.find(v => v.id === facilityId);
  if (!f) return { ok: false, reason: 'Not found' };
  const cost = upgradeCost(f, key);
  if (!isFinite(cost)) return { ok: false, reason: 'Max level reached' };
  if (s.cash < cost) return { ok: false, reason: 'Not enough cash' };
  s.cash -= cost; f.up[key] += 1;
  return { ok: true };
}
export interface UpgradeAllResult extends ActionResult { bought: number; spent: number }
export function buyUpgradeAll(s: GameState, facilityId: string): UpgradeAllResult {
  const f = s.facilities.find(v => v.id === facilityId);
  if (!f) return { ok: false, reason: 'Building not found', bought: 0, spent: 0 };
  const keys = ['capacity', 'quality', 'advertising', 'automation'];
  const gained: Record<string, number> = {};
  let bought = 0, spent = 0;
  let progress = true;
  while (progress) {
    progress = false;
    for (const k of keys) {
      const cost = upgradeCost(f, k);
      if (isFinite(cost) && s.cash >= cost) {
        const r = buyUpgrade(s, facilityId, k);
        if (r.ok) { bought++; spent += cost; gained[k] = (gained[k] || 0) + 1; progress = true; }
      }
    }
  }
  if (bought === 0) return { ok: false, reason: 'Nothing affordable to upgrade (all maxed or cash too low)', bought: 0, spent: 0 };
  const parts = keys.filter(k => gained[k]).map(k => UPGRADES[k].name.split(' (')[0] + ' +' + gained[k]);
  return { ok: true, bought, spent, message: '⬆️ ' + f.type + (f.productId ? ' · ' + P[f.productId].name : '') + ': ' + bought + ' level' + (bought > 1 ? 's' : '') + ' bought for $' + Math.round(spent).toLocaleString() + ' (' + parts.join(' · ') + ')' };
}
export function sellFacility(s: GameState, facilityId: string): ActionResult {
  const i = s.facilities.findIndex(v => v.id === facilityId);
  if (i < 0) return { ok: false };
  const f = s.facilities[i];
  s.cash += Math.round(facilityValue(f) * 0.8);
  if (f.stockQty > 0) addToPool(s, f.productId!, f.stockQty, f.stockCost, f.stockQuality);
  if (!s.ownedLand) s.ownedLand = [];
  if (!s.ownedLand.some(o => (o.cityId || 0) === (f.cityId || 0) && o.x === f.x && o.y === f.y)) s.ownedLand.push({ cityId: f.cityId || 0, x: f.x, y: f.y, price: f.landPaid || 0 }); // land stays yours: rebuild here free
  s.facilities.splice(i, 1);
  return { ok: true };
}
export function takeLoan(s: GameState): ActionResult {
  s.cash += LOAN_AMOUNT; s.debt += LOAN_AMOUNT;
  s.notices.push({ text: '🏦 Loan approved: +$2,500,000 at 9%. Interest ticks daily — expand wisely!', kind: 'good' });
  return { ok: true };
}
export function repayLoan(s: GameState, amount?: number): ActionResult {
  const pay = Math.min(amount || s.debt, s.debt, s.cash);
  s.cash -= pay; s.debt -= pay;
  return { ok: pay > 0 };
}



export const RESEARCH_MAX = 3;
export function researchCost(s: GameState, productId: string): number {
  const lvl = (s.tech && s.tech[productId]) || 0;
  if (lvl >= RESEARCH_MAX) return Infinity;
  const p = P[productId];
  return Math.round(180000 * Math.pow(2.2, lvl) * (0.7 + (p ? p.refPrice / 250 : 1))); // rescaled economy: base + divisor both x10 (pacing preserved)
}
export const RESEARCH_DAYS_PER_LEVEL = 30; // Lv1 = 30d, Lv2 = 60d, Lv3 = 90d
export function startResearch(s: GameState, productId: string): ActionResult {
  ensurePhase2State(s);
  const lvl = s.tech[productId] || 0;
  if (lvl >= RESEARCH_MAX) return { ok: false, reason: 'Already maxed (Lv3)' };
  if (s.research[productId]) return { ok: false, reason: 'Research already in progress for ' + P[productId].name + ' (' + Math.ceil(s.research[productId].daysLeft) + 'd left)' };
  const cost = researchCost(s, productId);
  if (!isFinite(cost)) return { ok: false, reason: 'Already maxed (Lv3)' };
  if (s.cash < cost) return { ok: false, reason: 'Not enough cash for research' };
  s.cash -= cost;
  const days = RESEARCH_DAYS_PER_LEVEL * (lvl + 1);
  s.research[productId] = { targetLevel: lvl + 1, daysLeft: days, totalDays: days };
  s.notices.push({ text: '🔬 Research started: ' + P[productId].name + ' Lv' + (lvl + 1) + ' (' + days + ' days, $' + Math.round(cost).toLocaleString() + ' paid upfront).', kind: 'good' });
  return { ok: true, message: '🔬 Research started: ' + P[productId].name + ' Lv' + (lvl + 1) + ' — completes in ' + days + ' days.' };
}
export const buyResearch = startResearch; // back-compat alias
export function cityUnlockCost(s: GameState, cityId: number): number { return (CITIES[cityId] || {}).unlockCost || 0; }
export function unlockCity(s: GameState, cityId: number): ActionResult {
  ensurePhase2State(s);
  if (cityId < s.citiesUnlocked) return { ok: false, reason: 'Already unlocked' };
  if (cityId > s.citiesUnlocked) return { ok: false, reason: 'Unlock the previous city first' };
  const cost = cityUnlockCost(s, cityId);
  if (s.cash < cost) return { ok: false, reason: 'Expansion costs ' + cost.toLocaleString() + ' — not enough cash' };
  s.cash -= cost; s.citiesUnlocked = cityId + 1;
  seedRivalCity(s, cityId); // rivals stake their claim in the new city too
  s.notices.push({ text: CITIES[cityId].emoji + ' You expanded into ' + CITIES[cityId].name + '! ' + CITIES[cityId].blurb, kind: 'good' });
  return { ok: true };
}
