import { PRODUCTS, P, ALL_BUILD, UPGRADES, RESERVABLE, INDUSTRIES } from './data.js';
import { trafficAt, MAP_W, MAP_H, landPrice, landBuyoutPrice } from './geo.js';
import type { Product } from './data.js';

export interface FacilityUpgrades { capacity: number; quality: number; advertising: number; automation: number }
export interface Facility {
  id: string; kind: string; type: string; productId: string | null; x: number; y: number; cityId: number;
  builtDay: number; ageDays: number; traffic: number; up: FacilityUpgrades; buyMarket: boolean;
  price: number; stockQty: number; stockCost: number; stockQuality: number; reserve: number | null; landPaid: number;
  producedTotal: number; soldTotal: number; profitTotal: number;
  lastProduced: number; lastSold: number; lastProfit: number; lastBoughtMarket: number;
  lastRent: number; lastMediaRevenue: number; stockoutDays: number;
  lastQuality?: number; lastShare?: number; depleted?: boolean; _depletedNotified?: boolean;
  offlineDays?: number; // >0 while under repair after a disaster
}
export interface EventOption { id: string; label: string; desc: string }
export interface PendingEvent {
  id: string; title: string; text: string; options: EventOption[]; defaultOption: string; expiresDay: number;
  meta?: Record<string, any>;
}
export interface PoolSlot { qty: number; avgCost: number; quality: number; lastSource?: string }
export interface NeutralPlot { x: number; y: number; cityId: number; kind: 'house' | 'shop' | 'office' | 'tower' }
export interface OwnedPlot { cityId: number; x: number; y: number; price: number }
export interface RivalProductStats { price: number; quality: number; brand: number; strength: number }
export interface RivalFacility { id: string; kind: string; type: string; productId: string | null; x: number; y: number; cityId: number; builtDay: number }
export interface Rival { id: string; name: string; personality: string; emoji: string; color: string; products: Record<string, RivalProductStats>; sharesOut: number; sharesOwned: number; takenOver: boolean; price: number; prevPrice: number; sentiment: number; facilities: RivalFacility[]; cash: number; specialty: string; lastRetaliateDay?: number }
export interface PlayerStock { sharesOut: number; ownedShares: number; price: number; prevPrice: number }
export interface GlobalCompany {
  id: string; name: string; ticker: string; emoji: string; sector: string; country: string;
  sharesOut: number; sharesOwned: number; costBasis: number; // cost of currently held shares
  price: number; prevPrice: number; fairValue: number; momentum: number; volatility: number;
  dividendYield: number; baseProfit: number; acquired: boolean; history: number[];
  eps: number; peTarget: number; nextEarningsDay: number;
  shortShares: number; shortProceeds: number;
  bidPremium: number; rejectedOnce?: boolean; delisted?: boolean; ipoDay?: number;
}
export interface GlobalOrder { id: string; companyId: string; side: 'buy' | 'sell'; type: 'limit' | 'stop'; shares: number; trigger: number; placedDay: number }
export interface GlobalNewsItem { id: string; day: number; kind: 'good' | 'bad' | 'rumor' | 'confirm' | 'deny' | 'info'; companyId?: string; text: string }
export interface GlobalRumor { id: string; companyId: string; direction: number; impact: number; resolveDay: number; confirm: boolean; label: string }
export interface GlobalMarket {
  index: number; prevIndex: number; sentiment: number; companies: GlobalCompany[];
  totalDividends: number; subsidiaryIncomeTotal: number;
  news: GlobalNewsItem[]; rumors: GlobalRumor[];
  orders: GlobalOrder[]; marginLoan: number; marginCalls: number; marginInterestTotal: number; ipoCount: number;
}
export interface GameState {
  day: number; cash: number; debt: number; facilities: Facility[];
  pool: Record<string, PoolSlot>; brand: Record<string, { awareness: number; loyalty: number }>;
  rivals: Rival[]; tech: Record<string, number>; research: Record<string, { targetLevel: number; daysLeft: number; totalDays: number }>; citiesUnlocked: number;
  neutrals: NeutralPlot[]; ownedLand: OwnedPlot[];
  mediaRevenueTotal?: number; rentRevenueTotal?: number; playerStock: PlayerStock; globalMarket: GlobalMarket;
  macro: number; macroLabel: string; supplyFactor: number; supplyLabel: string; supplyByProduct: Record<string, number>;
  trends: Record<string, { factor: number; daysLeft: number }>;
  stats: { totalSales: number; totalProfit: number; lastDayProfit: number; lastDaySales: number; unitsSold: number; bestDayProfit: number };
  productStats: Record<string, { sold: number; share: number }>;
  notices: { text: string; kind: string }[]; salePops: { facilityId: string; amount: number; units: number }[];
  milestonesDone: Record<string, boolean>; gameOver: boolean; won: boolean; _factorySeq?: number;
  pendingEvent: PendingEvent | null; insuranceDaysLeft: number; lastInsuranceOfferDay: number;
  wageBoostDays: number; strikeDaysLeft: number;
  winModalShown?: boolean; bankruptModalShown?: boolean;
  lastDecisionDay?: number;
}
let uid = 1;
const GLOBAL_DEFS = [
  { id: 'g_sakura', name: 'Sakura Electronics', ticker: 'SKR', emoji: '🌸', sector: 'Technology', country: 'Japan', sharesOut: 180000, price: 220, volatility: 0.034, dividendYield: 0.012, baseProfit: 14000 },
  { id: 'g_aether', name: 'Aether Systems', ticker: 'AET', emoji: '💻', sector: 'Technology', country: 'USA', sharesOut: 160000, price: 240, volatility: 0.036, dividendYield: 0.008, baseProfit: 15000 },
  { id: 'g_dragonfly', name: 'Dragonfly Cloud', ticker: 'DRG', emoji: '☁️', sector: 'Technology', country: 'China', sharesOut: 200000, price: 110, volatility: 0.038, dividendYield: 0.010, baseProfit: 14000 },
  { id: 'g_borealis', name: 'Borealis AI', ticker: 'BOR', emoji: '🤖', sector: 'Technology', country: 'Finland', sharesOut: 70000, price: 90, volatility: 0.040, dividendYield: 0.005, baseProfit: 5000 },
  { id: 'g_rhein', name: 'Rheinland Motors', ticker: 'RHM', emoji: '🚗', sector: 'Automotive', country: 'Germany', sharesOut: 140000, price: 310, volatility: 0.028, dividendYield: 0.025, baseProfit: 16000 },
  { id: 'g_toscana', name: 'Toscana Motors', ticker: 'TOS', emoji: '🏎️', sector: 'Automotive', country: 'Italy', sharesOut: 60000, price: 170, volatility: 0.030, dividendYield: 0.022, baseProfit: 6200 },
  { id: 'g_kestrel', name: 'Kestrel EV', ticker: 'KSE', emoji: '⚡', sector: 'Automotive', country: 'USA', sharesOut: 120000, price: 150, volatility: 0.045, dividendYield: 0.005, baseProfit: 9000 },
  { id: 'g_nordic', name: 'Nordic Steel', ticker: 'NRD', emoji: '🏭', sector: 'Materials', country: 'Norway', sharesOut: 100000, price: 95, volatility: 0.030, dividendYield: 0.020, baseProfit: 6000 },
  { id: 'g_andes', name: 'Andes Mining', ticker: 'AND', emoji: '⛏️', sector: 'Materials', country: 'Chile', sharesOut: 80000, price: 65, volatility: 0.038, dividendYield: 0.030, baseProfit: 5200 },
  { id: 'g_kimberley', name: 'Kimberley Diamonds', ticker: 'KIM', emoji: '💎', sector: 'Materials', country: 'South Africa', sharesOut: 50000, price: 140, volatility: 0.040, dividendYield: 0.025, baseProfit: 4600 },
  { id: 'g_outback', name: 'Outback Iron', ticker: 'OUT', emoji: '🪨', sector: 'Materials', country: 'Australia', sharesOut: 90000, price: 80, volatility: 0.032, dividendYield: 0.028, baseProfit: 5600 },
  { id: 'g_oasis', name: 'Oasis Energy', ticker: 'OAS', emoji: '🛢️', sector: 'Energy', country: 'UAE', sharesOut: 220000, price: 145, volatility: 0.032, dividendYield: 0.035, baseProfit: 21000 },
  { id: 'g_northsea', name: 'NorthSea Petroleum', ticker: 'NSP', emoji: '🌊', sector: 'Energy', country: 'Norway', sharesOut: 130000, price: 190, volatility: 0.028, dividendYield: 0.042, baseProfit: 16000 },
  { id: 'g_caspian', name: 'Caspian Gas', ticker: 'CSP', emoji: '🔥', sector: 'Energy', country: 'Kazakhstan', sharesOut: 100000, price: 120, volatility: 0.030, dividendYield: 0.035, baseProfit: 11000 },
  { id: 'g_solaris', name: 'Solaris Renewables', ticker: 'SLR', emoji: '☀️', sector: 'Energy', country: 'Spain', sharesOut: 80000, price: 95, volatility: 0.042, dividendYield: 0.008, baseProfit: 5200 },
  { id: 'g_crown', name: 'Crown & County Bank', ticker: 'CRN', emoji: '🏦', sector: 'Finance', country: 'UK', sharesOut: 160000, price: 180, volatility: 0.022, dividendYield: 0.040, baseProfit: 15000 },
  { id: 'g_manhattan', name: 'Manhattan Capital', ticker: 'MHC', emoji: '🗽', sector: 'Finance', country: 'USA', sharesOut: 110000, price: 260, volatility: 0.022, dividendYield: 0.032, baseProfit: 14000 },
  { id: 'g_zurich', name: 'Zurich Assurance', ticker: 'ZUR', emoji: '🛡️', sector: 'Finance', country: 'Switzerland', sharesOut: 90000, price: 210, volatility: 0.018, dividendYield: 0.038, baseProfit: 10500 },
  { id: 'g_pacific', name: 'Pacific Trust', ticker: 'PTR', emoji: '🌏', sector: 'Finance', country: 'Singapore', sharesOut: 70000, price: 130, volatility: 0.024, dividendYield: 0.030, baseProfit: 6000 },
  { id: 'g_helvetia', name: 'Helvetia Pharma', ticker: 'HLV', emoji: '💊', sector: 'Healthcare', country: 'Switzerland', sharesOut: 120000, price: 260, volatility: 0.026, dividendYield: 0.015, baseProfit: 13000 },
  { id: 'g_kyoto', name: 'Kyoto Biotech', ticker: 'KYB', emoji: '🧬', sector: 'Healthcare', country: 'Japan', sharesOut: 70000, price: 175, volatility: 0.035, dividendYield: 0.006, baseProfit: 6200 },
  { id: 'g_meridian', name: 'Meridian Health', ticker: 'MRH', emoji: '🏥', sector: 'Healthcare', country: 'UK', sharesOut: 150000, price: 115, volatility: 0.020, dividendYield: 0.025, baseProfit: 12000 },
  { id: 'g_merlion', name: 'Merlion Ports', ticker: 'MRP', emoji: '🚢', sector: 'Logistics', country: 'Singapore', sharesOut: 90000, price: 120, volatility: 0.024, dividendYield: 0.020, baseProfit: 9000 },
  { id: 'g_aegean', name: 'Aegean Shipping', ticker: 'AEG', emoji: '⛴️', sector: 'Logistics', country: 'Greece', sharesOut: 80000, price: 105, volatility: 0.034, dividendYield: 0.030, baseProfit: 6500 },
  { id: 'g_transsib', name: 'TransSiberian Rail', ticker: 'TSR', emoji: '🚂', sector: 'Logistics', country: 'Russia', sharesOut: 60000, price: 70, volatility: 0.030, dividendYield: 0.026, baseProfit: 4200 },
  { id: 'g_vesuvio', name: 'Vesuvio Foods', ticker: 'VES', emoji: '🍝', sector: 'Consumer', country: 'Italy', sharesOut: 100000, price: 85, volatility: 0.020, dividendYield: 0.028, baseProfit: 7000 },
  { id: 'g_nordichome', name: 'Nordic Home', ticker: 'NOH', emoji: '🛋️', sector: 'Consumer', country: 'Sweden', sharesOut: 75000, price: 125, volatility: 0.024, dividendYield: 0.022, baseProfit: 5800 },
  { id: 'g_kalahari', name: 'Kalahari Coffee', ticker: 'KAL', emoji: '☕', sector: 'Consumer', country: 'Kenya', sharesOut: 50000, price: 160, volatility: 0.030, dividendYield: 0.015, baseProfit: 4200 },
  { id: 'g_maple', name: 'Maple Leaf Retail', ticker: 'MLR', emoji: '🍁', sector: 'Consumer', country: 'Canada', sharesOut: 130000, price: 105, volatility: 0.025, dividendYield: 0.020, baseProfit: 9000 },
  { id: 'g_nipponmobile', name: 'Nippon Mobile', ticker: 'NPM', emoji: '📱', sector: 'Telecom', country: 'Japan', sharesOut: 240000, price: 140, volatility: 0.020, dividendYield: 0.030, baseProfit: 20000 },
  { id: 'g_orion', name: 'Orion Telecom', ticker: 'ORN', emoji: '📡', sector: 'Telecom', country: 'France', sharesOut: 140000, price: 110, volatility: 0.022, dividendYield: 0.032, baseProfit: 11000 },
  { id: 'g_andespower', name: 'Andes Power', ticker: 'ANP', emoji: '🔌', sector: 'Utilities', country: 'Chile', sharesOut: 60000, price: 75, volatility: 0.018, dividendYield: 0.040, baseProfit: 4400 },
  { id: 'g_rhinewater', name: 'Rhine Water', ticker: 'RHW', emoji: '💧', sector: 'Utilities', country: 'Germany', sharesOut: 80000, price: 150, volatility: 0.016, dividendYield: 0.034, baseProfit: 7000 },
  { id: 'g_quantum', name: 'Quantum Dynamics', ticker: 'QDM', emoji: '🔬', sector: 'Technology', country: 'Canada', sharesOut: 90000, price: 200, volatility: 0.040, dividendYield: 0.006, baseProfit: 8000 },
  { id: 'g_sahara', name: 'Sahara Solar', ticker: 'SHS', emoji: '🌞', sector: 'Energy', country: 'Morocco', sharesOut: 70000, price: 115, volatility: 0.034, dividendYield: 0.012, baseProfit: 5600 },
];
export function peForSector(sector: string): number {
  return ({ Technology: 26, Healthcare: 22, Consumer: 18, Utilities: 13, Energy: 10, Finance: 11, Automotive: 9, Materials: 10, Logistics: 13, Telecom: 14 } as Record<string, number>)[sector] || 15;
}
export function initGlobalCompany(def: any, index: number): GlobalCompany {
  const p = Math.round(def.price * (0.9 + (hash01(index * 7 + 3)) * 0.2));
  const peTarget = Math.round(peForSector(def.sector) * (0.9 + hash01(index * 11 + 5) * 0.2) * 10) / 10;
  const eps = Math.round((p / peTarget) * 100) / 100;
  return {
    ...def, sharesOwned: 0, costBasis: 0, price: p, prevPrice: p, fairValue: p, momentum: 0, acquired: false, history: [p],
    eps, peTarget, nextEarningsDay: 20 + ((index * 9) % 60),
    shortShares: 0, shortProceeds: 0, bidPremium: 1.15, rejectedOnce: false, delisted: false,
  };
}
export const IPO_CANDIDATES = [
  { id: 'g_nordwind', name: 'Nordwind Wind', ticker: 'NWD', emoji: '🌬️', sector: 'Utilities', country: 'Denmark', sharesOut: 60000, price: 90, volatility: 0.030, dividendYield: 0.020, baseProfit: 5000 },
  { id: 'g_silicon', name: 'Silicon Harbor', ticker: 'SLH', emoji: '🖥️', sector: 'Technology', country: 'Taiwan', sharesOut: 85000, price: 160, volatility: 0.042, dividendYield: 0.010, baseProfit: 7500 },
  { id: 'g_amazonia', name: 'Amazonia Agrico', ticker: 'AMZ', emoji: '🌿', sector: 'Consumer', country: 'Brazil', sharesOut: 70000, price: 70, volatility: 0.028, dividendYield: 0.025, baseProfit: 4800 },
  { id: 'g_redsea', name: 'Red Sea Freight', ticker: 'RSF', emoji: '🛳️', sector: 'Logistics', country: 'Egypt', sharesOut: 65000, price: 95, volatility: 0.030, dividendYield: 0.022, baseProfit: 5200 },
  { id: 'g_verde', name: 'Verde Motors', ticker: 'VRD', emoji: '🛵', sector: 'Automotive', country: 'Mexico', sharesOut: 60000, price: 80, volatility: 0.036, dividendYield: 0.012, baseProfit: 4200 },
  { id: 'g_lumen', name: 'Lumen Grid', ticker: 'LMG', emoji: '⚡', sector: 'Utilities', country: 'Sweden', sharesOut: 55000, price: 110, volatility: 0.018, dividendYield: 0.036, baseProfit: 5200 },
  { id: 'g_everest', name: 'Everest Bank', ticker: 'EVB', emoji: '🏔️', sector: 'Finance', country: 'Nepal', sharesOut: 50000, price: 60, volatility: 0.022, dividendYield: 0.030, baseProfit: 3600 },
  { id: 'g_pacificbio', name: 'Pacific BioLabs', ticker: 'PBL', emoji: '🧪', sector: 'Healthcare', country: 'Australia', sharesOut: 50000, price: 140, volatility: 0.038, dividendYield: 0.005, baseProfit: 4000 },
];
export function createGlobalMarket(): GlobalMarket {
  const companies: GlobalCompany[] = GLOBAL_DEFS.map((c, i) => initGlobalCompany(c, i));
  return { index: 1000, prevIndex: 1000, sentiment: 0, companies, totalDividends: 0, subsidiaryIncomeTotal: 0, news: [], rumors: [], orders: [], marginLoan: 0, marginCalls: 0, marginInterestTotal: 0, ipoCount: 0 };
}
function rivalProduct(p: Product): RivalProductStats {
  return {
    price: p.refPrice * (0.92 + Math.random() * 0.2),
    quality: p.baseQuality + (Math.random() * 16 - 8),
    brand: 35 + Math.random() * 35,
    strength: 0.55 + Math.random() * 0.5,
  };
}
export function createState(): GameState {
  const rivals: Rival[] = [
    { id: 'r1', name: 'Titan Goods Co.', personality: 'Price-cutter', emoji: '🦖', color: '#e4572e', products: {}, sharesOut: 100000, sharesOwned: 0, takenOver: false, price: 170, prevPrice: 170, sentiment: 1, facilities: [], cash: 9000000, specialty: '' },
    { id: 'r2', name: 'Nova Products',   personality: 'Innovator',    emoji: '🚀', color: '#4c6ef5', products: {}, sharesOut: 100000, sharesOwned: 0, takenOver: false, price: 230, prevPrice: 230, sentiment: 1, facilities: [], cash: 7500000, specialty: '' },
    { id: 'r3', name: 'OldMoney Ltd.',   personality: 'Monopolist',   emoji: '🎩', color: '#9775fa', products: {}, sharesOut: 100000, sharesOwned: 0, takenOver: false, price: 290, prevPrice: 290, sentiment: 1, facilities: [], cash: 11000000, specialty: '' },
  ];
  PRODUCTS.filter(p => p.tier === 'finished').forEach(p => {
    rivals.forEach(r => { r.products[p.id] = rivalProduct(p); });
  });
  rivals.forEach((r, i) => {
    r.sharesOut = 100000; r.sharesOwned = 0; r.takenOver = false;
    r.price = 140 + i * 60 + Math.random() * 60; r.prevPrice = r.price; r.sentiment = 1;
  });
  { // randomized distinct industry specialties for this save
    const pool = Object.keys(INDUSTRIES);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    rivals.forEach((r, idx) => { r.specialty = pool[idx % pool.length]; });
  }
  const seedCtx = { facilities: [], rivals } as unknown as GameState;
  seedRivalCity(seedCtx, 0);
  const pool = {};
  PRODUCTS.forEach(p => { pool[p.id] = { qty: 0, avgCost: p.wholesale, quality: p.baseQuality }; });
  const brand = {};
  PRODUCTS.forEach(p => { brand[p.id] = { awareness: 12, loyalty: 30 }; });
  const state: GameState = {
    day: 1, cash: 7500000, debt: 0,
    facilities: [], pool, brand,
    rivals,
    tech: {}, research: {}, citiesUnlocked: 1, mediaRevenueTotal: 0, rentRevenueTotal: 0,
    playerStock: { sharesOut: 100000, ownedShares: 100000, price: 75, prevPrice: 75 },
    globalMarket: createGlobalMarket(),
    macro: 1.0, macroLabel: 'Steady growth',
    supplyFactor: 1.0, supplyLabel: '', supplyByProduct: {},
    trends: {},            // productId -> {factor, daysLeft}
    stats: { totalSales: 0, totalProfit: 0, lastDayProfit: 0, lastDaySales: 0, unitsSold: 0, bestDayProfit: 0 },
    productStats: {},      // productId -> {sold7d[], share}
    notices: [],           // {text, kind} consumed by UI
    salePops: [],          // {facilityId, amount, units} consumed by UI (throttled there)
    milestonesDone: {},
    gameOver: false, won: false,
    _factorySeq: uid,
    neutrals: [], ownedLand: [],
    pendingEvent: null, insuranceDaysLeft: 0, lastInsuranceOfferDay: -9999, wageBoostDays: 0, strikeDaysLeft: 0,
    winModalShown: false, bankruptModalShown: false, lastDecisionDay: -9999,
  };
  seedNeutrals(state, 0);
  seedPlayerStartPlot(state);
  return state;
}

// ---------- Rival land competition ----------
function hash01(n: number): number { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
const HQ_TILES: [number, number][] = [[0, 0], [MAP_W - 1, 0], [0, MAP_H - 1]];
export const PRIMARY_FOR: Record<string, string> = {
  wheat: 'wheat', flour: 'wheat', bread: 'wheat', cake: 'wheat',
  cheese: 'milk', milk: 'milk',
  timber: 'timber', lumber: 'timber', furniture: 'timber',
  cotton: 'cotton', fabric: 'cotton', apparel: 'cotton',
  iron: 'iron', steel: 'iron', tools: 'iron', autos: 'iron',
  copper: 'copper', circuit: 'copper', electronics: 'copper',
  crude: 'crude', plastic: 'crude', toys: 'crude',
};
function occupiedKeys(s: GameState, cityId: number): Set<string> {
  const occ = new Set<string>();
  s.facilities.forEach(f => { if ((f.cityId || 0) === cityId) occ.add(f.x + ',' + f.y); });
  (s.rivals || []).forEach(r => (r.facilities || []).forEach(f => { if ((f.cityId || 0) === cityId) occ.add(f.x + ',' + f.y); }));
  if (cityId === 0) HQ_TILES.forEach(t => occ.add(t[0] + ',' + t[1]));
  return occ;
}
function bestPlot(s: GameState, cityId: number, pref: 'busy' | 'quiet' | 'mid', rival?: Rival): { x: number; y: number } | null {
  const occ = occupiedKeys(s, cityId);
  const cands: { x: number; y: number; score: number }[] = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (occ.has(x + ',' + y)) continue;
    const t = trafficAt(x, y, cityId);
    const jitter = hash01(x * 31 + y * 17 + cityId * 7) * 0.06;
    const score = pref === 'busy' ? t + jitter : pref === 'quiet' ? -t + jitter : -Math.abs(t - 1.0) + jitter;
    cands.push({ x, y, score });
  }
  if (!cands.length) return null;
  cands.sort((p, q) => q.score - p.score);
  let pool = cands.slice(0, 15); // scattered choice among the best plots, not the single argmax
  if (rival) {
    const own = rival.facilities || [];
    const spaced = pool.filter(c => own.every(f => Math.abs(f.x - c.x) + Math.abs(f.y - c.y) >= 3) && (s.rivals || []).every(r2 => r2 === rival || (r2.facilities || []).every(f => Math.abs(f.x - c.x) + Math.abs(f.y - c.y) >= 2)));
    if (spaced.length) pool = spaced;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}
export function seedNeutrals(s: GameState, cityId: number): void {
  if (!s.neutrals) s.neutrals = [];
  const occ = occupiedKeys(s, cityId);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (occ.has(x + ',' + y)) continue;
    const t = trafficAt(x, y, cityId);
    const density = t > 1.25 ? 0.85 : t > 0.95 ? 0.7 : t > 0.75 ? 0.5 : 0.35;
    if (hash01(x * 17 + y * 29 + cityId * 101) < density) {
      const h = hash01(x * 7 + y * 13 + cityId);
      s.neutrals.push({ x, y, cityId, kind: h < 0.45 ? 'house' : h < 0.78 ? 'shop' : h < 0.93 ? 'office' : 'tower' });
    }
  }
}
export function seedPlayerStartPlot(s: GameState): void {
  if (!s.ownedLand) s.ownedLand = [];
  if (s.ownedLand.length > 0) return;
  const occ = occupiedKeys(s, 0);
  const neu = new Set((s.neutrals || []).filter(n => n.cityId === 0).map(n => n.x + ',' + n.y));
  let best: { x: number; y: number } | null = null, bestScore = Infinity;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (occ.has(x + ',' + y) || neu.has(x + ',' + y)) continue;
    const t = trafficAt(x, y, 0);
    if (t > 0.75) continue;
    const score = t + hash01(x * 31 + y * 17) * 0.05;
    if (score < bestScore) { bestScore = score; best = { x, y }; }
  }
  if (best) s.ownedLand.push({ cityId: 0, x: best.x, y: best.y, price: 0 });
}
export function seedRivalFacility(s: GameState, rival: Rival, cityId: number, kind: 'store' | 'factory' | 'primary', productId: string): RivalFacility | null {
  const opt = ALL_BUILD.find(o => o.kind === kind && o.product === productId);
  if (!opt) return null;
  const plot = bestPlot(s, cityId, kind === 'store' ? 'busy' : kind === 'factory' ? 'mid' : 'quiet', rival);
  if (!plot) return null;
  const neutralIdx = (s.neutrals || []).findIndex(n => (n.cityId || 0) === cityId && n.x === plot.x && n.y === plot.y);
  const landCost = neutralIdx >= 0 ? landBuyoutPrice(plot.x, plot.y, cityId) : landPrice(plot.x, plot.y, cityId);
  if ((rival.cash || 0) < opt.cost + landCost) return null;
  rival.cash -= opt.cost + landCost;
  if (neutralIdx >= 0) s.neutrals.splice(neutralIdx, 1);
  if (!rival.facilities) rival.facilities = [];
  const rf: RivalFacility = { id: nextId(), kind, type: opt.type, productId, x: plot.x, y: plot.y, cityId, builtDay: s.day || 1 };
  rival.facilities.push(rf);
  return rf;
}
export function seedRivalCity(s: GameState, cityId: number): void {
  const fallbacks = ['bread', 'electronics', 'apparel'];
  (s.rivals || []).forEach((r, ri) => {
    if (r.takenOver) return;
    r.cash = (r.cash || 0) + 4000000; // entry budget for the new city (rescaled economy)
    const spec = INDUSTRIES[r.specialty]?.products || [fallbacks[ri % fallbacks.length]];
    const flagship = spec[0];
    seedRivalFacility(s, r, cityId, 'store', flagship);
    seedRivalFacility(s, r, cityId, 'factory', flagship);
    seedRivalFacility(s, r, cityId, 'primary', PRIMARY_FOR[flagship] || flagship);
    seedRivalFacility(s, r, cityId, 'store', spec[1 % spec.length]);
  });
}

// ---------- Helpers ----------
export function facilityValue(f: Facility): number {
  const opt = ALL_BUILD.find(o => o.type === f.type && o.product === f.productId!);
  if (!opt) return 0;
  let v = opt.cost + (f.landPaid || 0);
  ['capacity', 'quality', 'advertising', 'automation'].forEach(k => {
    v += f.up[k] * UPGRADES[k].baseCost;
  });
  v *= 0.85;
  if (f.kind === 'realestate') v *= 1 + (f.ageDays || 0) * 0.001; // ~36%/year appreciation
  return v;
}
export function companyEquity(s: GameState): number {
  let eq = s.cash - s.debt;
  s.facilities.forEach(f => { eq += facilityValue(f); });
  PRODUCTS.forEach(p => { eq += s.pool[p.id].qty * p.wholesale * 0.7; });
  s.facilities.filter(f => f.kind === 'store').forEach(f => {
    eq += (f.stockQty || 0) * P[f.productId!].wholesale * 0.7;
  });
  return eq;
}
/** Founder's wealth: your ownership fraction of company equity + value of rival shares you hold.
    Issuing/selling your own shares is therefore (approx.) wealth-neutral — no issue-to-win exploit. */
export function netWorth(s: GameState): number {
  const ps = s.playerStock;
  const ownFrac = ps && ps.sharesOut ? Math.max(0, Math.min(1, ps.ownedShares / ps.sharesOut)) : 1;
  let nw = Math.max(0, companyEquity(s)) * ownFrac;
  (s.rivals || []).forEach(r => { if (!r.takenOver && r.sharesOwned) nw += r.sharesOwned * (r.price || 0); });
  let gmVal = 0, gmShort = 0;
  ((s.globalMarket && s.globalMarket.companies) || []).forEach(c => {
    if (c.delisted) return;
    if (c.acquired) gmVal += c.sharesOut * (c.price || 0);
    else {
      if (c.sharesOwned) gmVal += c.sharesOwned * (c.price || 0);
      if (c.shortShares) gmShort += c.shortShares * (c.price || 0);
    }
  });
  nw += gmVal - gmShort - ((s.globalMarket && s.globalMarket.marginLoan) || 0);
  return nw;
}
export function upgradeCost(f: Facility, key: string): number {
  const u = UPGRADES[key];
  if (f.up[key] >= u.max) return Infinity;
  return Math.round(u.baseCost * Math.pow(u.costMult, f.up[key]));
}
export function supportBonus(s: GameState, kind: string): number {
  return s.facilities.filter(f => f.kind === 'support' && f.type === kind).length;
}
export function capacityOf(s: GameState, f: Facility): number {
  const opt = ALL_BUILD.find(o => o.type === f.type && o.product === f.productId!);
  let c = opt ? opt.capacity : 0;
  c *= (1 + 0.35 * f.up.capacity) * (1 + 0.08 * f.up.automation);
  return Math.round(c);
}
export function qualityOf(s: GameState, f: Facility, inputQuality: number | null): number {
  const p = P[f.productId!];
  let q = (inputQuality != null ? inputQuality : p.baseQuality);
  q += f.up.quality * 9;
  q += supportBonus(s, 'R&D Lab') * 5;
  q += ((s.tech && s.tech[f.productId!]) || 0) * 7; // Phase 2: per-product research
  return Math.max(5, Math.min(98, q));
}
export function seasonFactorFor(productId: string, day: number): number {
  const month = Math.floor(((day - 1) % 360) / 30); // 0..11
  if (productId === 'wheat' || productId === 'cotton') {
    return [0.75, 0.8, 1.0, 1.15, 1.25, 1.2, 1.1, 1.05, 1.0, 0.9, 0.8, 0.78][month];
  }
  if (productId === 'toys') return month >= 10 ? 1.55 : (month === 9 ? 1.25 : 0.95); // holiday toys
  if (productId === 'electronics') return month === 11 ? 1.25 : 1.0;
  if (productId === 'cake') return month >= 9 && month <= 11 ? 1.35 : 0.95; // holiday cakes
  if (productId === 'apparel') return (month >= 2 && month <= 3) || (month >= 8 && month <= 9) ? 1.25 : 0.9;
  if (productId === 'bread' || productId === 'milk') return 1.0;
  return 1.0;
}
export function monthName(day: number): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = Math.floor(((day - 1) % 360) / 30);
  const y = Math.floor((day - 1) / 360) + 1;
  return months[m] + ' Y' + y;
}

export function addToPool(s: GameState, productId: string, qty: number, unitCost: number, quality: number): void {
  if (qty <= 0) return;
  const slot = s.pool[productId];
  const total = slot.qty + qty;
  slot.avgCost = (slot.avgCost * slot.qty + unitCost * qty) / total;
  slot.quality = (slot.quality * slot.qty + quality * qty) / total;
  slot.qty = Math.min(total, 25000);
  slot.lastSource = slot.qty >= 25000 ? 'full' : slot.lastSource;
}
export function takeFromPool(s: GameState, productId: string, qty: number): number {
  const slot = s.pool[productId];
  const taken = Math.min(slot.qty, qty);
  slot.qty -= taken;
  return taken;
}


export function nextId() { return 'f' + (uid++); }

export const _unusedEnsureMarker = 0;
export function ensurePhase2State(s: GameState): GameState {
  if (!s.tech) s.tech = {};
  if (!s.research) s.research = {};
  Object.keys(s.research).forEach(k => { const pr = s.research[k]; if (!pr || typeof pr.daysLeft !== 'number' || !isFinite(pr.daysLeft) || pr.daysLeft < 0) delete s.research[k]; });
  if (!s.citiesUnlocked) s.citiesUnlocked = 1;
  if (!s.playerStock) s.playerStock = { sharesOut: 100000, ownedShares: 100000, price: Math.max(1, (s.cash || 7500000) / 100000), prevPrice: 75 };
  s.playerStock.prevPrice = s.playerStock.prevPrice || s.playerStock.price;
  s.playerStock.ownedShares = Math.max(0, Math.min(s.playerStock.ownedShares || 0, s.playerStock.sharesOut));
  (s.rivals || []).forEach((r, i) => {
    if (!r.sharesOut) r.sharesOut = 100000;
    if (r.sharesOwned == null) r.sharesOwned = 0;
    if (!r.facilities) r.facilities = [];
    if (typeof r.cash !== 'number') r.cash = 7500000;
    if (!r.specialty || !INDUSTRIES[r.specialty]) {
      const storeProd = (r.facilities || []).find(f => f.kind === 'store' && f.productId)?.productId;
      const derived = storeProd ? Object.keys(INDUSTRIES).find(k => INDUSTRIES[k].products.includes(storeProd)) : undefined;
      const used = new Set((s.rivals || []).filter(o => o !== r && o.specialty).map(o => o.specialty));
      r.specialty = derived || Object.keys(INDUSTRIES).find(k => !used.has(k)) || 'food';
    }
    if (r.sharesOwned > r.sharesOut) r.sharesOwned = r.sharesOut;
    if (!r.price) { r.price = 14 + i * 6; }
    if (!r.prevPrice) r.prevPrice = r.price;
    if (r.takenOver == null) r.takenOver = false;
      if (r.sentiment == null) r.sentiment = 1;
    // rivals created before electronics/oil existed lack some products:
    PRODUCTS.filter(p => p.tier === 'finished').forEach(p => { if (!r.products[p.id]) r.products[p.id] = rivalProduct(p); });
  });
  if (!s.pool) s.pool = {};
  if (!s.brand) s.brand = {};
  if (!s.trends) s.trends = {};
  if (!s.notices) s.notices = [];
  if (!s.salePops) s.salePops = [];
  if (!s.productStats) s.productStats = {};
  if (!s.supplyByProduct) s.supplyByProduct = {};
  if (typeof s.macro !== 'number') s.macro = 1;
  if (!s.macroLabel) s.macroLabel = 'Steady growth';
  if (typeof s.supplyFactor !== 'number') s.supplyFactor = 1;
  if (!s.stats) s.stats = { totalSales: 0, totalProfit: 0, lastDayProfit: 0, lastDaySales: 0, unitsSold: 0, bestDayProfit: 0 };
  else {
    const sd = { totalSales: 0, totalProfit: 0, lastDayProfit: 0, lastDaySales: 0, unitsSold: 0, bestDayProfit: 0 } as unknown as Record<string, number>;
    Object.keys(sd).forEach(k => { if (typeof (s.stats as unknown as Record<string, number>)[k] !== 'number') (s.stats as unknown as Record<string, number>)[k] = sd[k]; });
  }
  PRODUCTS.forEach(p => {
    if (!s.pool[p.id]) s.pool[p.id] = { qty: 0, avgCost: p.wholesale, quality: p.baseQuality };
    if (!s.brand[p.id]) s.brand[p.id] = { awareness: 12, loyalty: 30 };
    if (s.tech[p.id] == null) s.tech[p.id] = 0;
    if (!s.productStats[p.id]) s.productStats[p.id] = { sold: 0, share: 0 };
  });
  (s.facilities || []).forEach(f => {
    if (f.cityId == null) f.cityId = 0;
    if (f.ageDays == null) f.ageDays = 0;
    if (!f.up) f.up = { capacity: 0, quality: 0, advertising: 0, automation: 0 };
    else { f.up.capacity = f.up.capacity || 0; f.up.quality = f.up.quality || 0; f.up.advertising = f.up.advertising || 0; f.up.automation = f.up.automation || 0; }
    if (typeof f.stockQty !== 'number') f.stockQty = 0;
    if (typeof f.stockCost !== 'number') f.stockCost = f.productId ? P[f.productId].wholesale : 0;
    if (typeof f.stockQuality !== 'number') f.stockQuality = 60;
    if (typeof f.price !== 'number') f.price = f.productId ? P[f.productId].refPrice : 0;
    if (typeof f.landPaid !== 'number') f.landPaid = landPrice(f.x, f.y, f.cityId || 0);
    if (typeof f.traffic !== 'number') f.traffic = 1;
    // Reserve: null = infinite (JSON-safe; Infinity used to serialize to null and falsely deplete farms).
    if (f.productId && RESERVABLE[f.productId] !== undefined) {
      if (typeof f.reserve !== 'number' || !isFinite(f.reserve)) { f.reserve = RESERVABLE[f.productId]; f.depleted = false; f._depletedNotified = false; }
    } else {
      f.reserve = null;
      if (f.depleted) { f.depleted = false; f._depletedNotified = false; }
    }
  });
  if (!s.neutrals) s.neutrals = [];
  if (s.pendingEvent === undefined) s.pendingEvent = null;
  if (typeof s.insuranceDaysLeft !== 'number' || !isFinite(s.insuranceDaysLeft)) s.insuranceDaysLeft = 0;
  if (typeof s.lastInsuranceOfferDay !== 'number') s.lastInsuranceOfferDay = -9999;
  if (typeof s.wageBoostDays !== 'number' || !isFinite(s.wageBoostDays)) s.wageBoostDays = 0;
  if (typeof s.strikeDaysLeft !== 'number' || !isFinite(s.strikeDaysLeft)) s.strikeDaysLeft = 0;
  if (typeof s.winModalShown !== 'boolean') s.winModalShown = false;
  if (typeof s.bankruptModalShown !== 'boolean') s.bankruptModalShown = false;
  if (typeof s.lastDecisionDay !== 'number' || !isFinite(s.lastDecisionDay)) s.lastDecisionDay = -9999;
  if (s.pendingEvent && (!Array.isArray(s.pendingEvent.options) || !s.pendingEvent.options.length)) s.pendingEvent = null;
  if (!s.ownedLand) s.ownedLand = s.facilities.map(f => ({ cityId: f.cityId || 0, x: f.x, y: f.y, price: f.landPaid || 0 }));
  if (!s.globalMarket || !Array.isArray(s.globalMarket.companies) || !s.globalMarket.companies.length) s.globalMarket = createGlobalMarket();
  else {
    const gm = s.globalMarket;
    if (typeof gm.index !== 'number' || !isFinite(gm.index)) gm.index = 1000;
    if (typeof gm.prevIndex !== 'number') gm.prevIndex = gm.index;
    if (typeof gm.sentiment !== 'number' || !isFinite(gm.sentiment)) gm.sentiment = 0;
    if (typeof gm.totalDividends !== 'number') gm.totalDividends = 0;
    if (typeof gm.subsidiaryIncomeTotal !== 'number') gm.subsidiaryIncomeTotal = 0;
    if (!Array.isArray(gm.news)) gm.news = [];
    if (!Array.isArray(gm.rumors)) gm.rumors = [];
    if (!Array.isArray(gm.orders)) gm.orders = [];
    if (typeof gm.marginLoan !== 'number' || !isFinite(gm.marginLoan)) gm.marginLoan = 0;
    if (typeof gm.marginCalls !== 'number' || !isFinite(gm.marginCalls)) gm.marginCalls = 0;
    if (typeof gm.marginInterestTotal !== 'number' || !isFinite(gm.marginInterestTotal)) gm.marginInterestTotal = 0;
    if (typeof gm.ipoCount !== 'number' || !isFinite(gm.ipoCount)) gm.ipoCount = 0;
    GLOBAL_DEFS.forEach(def => {
      let c = gm.companies.find(v => v.id === def.id);
      if (!c) { // new company added after save was created
        c = initGlobalCompany(def, gm.companies.length);
        gm.companies.push(c);
      }
      if (typeof c.price !== 'number' || !isFinite(c.price) || c.price <= 0) c.price = def.price;
      if (typeof c.prevPrice !== 'number' || !isFinite(c.prevPrice)) c.prevPrice = c.price;
      if (typeof c.fairValue !== 'number' || !isFinite(c.fairValue) || c.fairValue <= 0) c.fairValue = c.price;
      if (typeof c.sharesOwned !== 'number' || !isFinite(c.sharesOwned)) c.sharesOwned = 0;
      if (typeof c.costBasis !== 'number' || !isFinite(c.costBasis)) c.costBasis = 0;
      if (typeof c.momentum !== 'number' || !isFinite(c.momentum)) c.momentum = 0;
      if (typeof c.volatility !== 'number' || !isFinite(c.volatility)) c.volatility = def.volatility;
      if (typeof c.dividendYield !== 'number' || !isFinite(c.dividendYield)) c.dividendYield = def.dividendYield;
      if (typeof c.baseProfit !== 'number' || !isFinite(c.baseProfit)) c.baseProfit = def.baseProfit;
      if (typeof c.acquired !== 'boolean') c.acquired = false;
      if (!Array.isArray(c.history) || !c.history.length) c.history = [c.price];
    });
    // normalize new market/company fields for all companies (including IPOs)
    gm.companies.forEach((c, idx) => {
      if (typeof c.peTarget !== 'number' || !isFinite(c.peTarget) || c.peTarget <= 0) c.peTarget = peForSector(c.sector);
      if (typeof c.eps !== 'number' || !isFinite(c.eps) || c.eps <= 0) c.eps = Math.max(0.01, (c.price || 1) / c.peTarget);
      if (typeof c.nextEarningsDay !== 'number' || !isFinite(c.nextEarningsDay)) c.nextEarningsDay = 30 + ((idx * 9) % 60);
      if (typeof c.shortShares !== 'number' || !isFinite(c.shortShares)) c.shortShares = 0;
      if (typeof c.shortProceeds !== 'number' || !isFinite(c.shortProceeds)) c.shortProceeds = 0;
      if (typeof c.bidPremium !== 'number' || !isFinite(c.bidPremium) || c.bidPremium < 1) c.bidPremium = 1.15;
      if (typeof c.rejectedOnce !== 'boolean') c.rejectedOnce = false;
      if (typeof c.delisted !== 'boolean') c.delisted = false;
      if (c.delisted) { c.price = 0; c.fairValue = 0; }
    });
  }
  seedPlayerStartPlot(s);
  for (let cid = 0; cid < (s.citiesUnlocked || 1); cid++) {
    if (!(s.neutrals || []).some(n => n.cityId === cid)) seedNeutrals(s, cid);
    const anyFac = (s.rivals || []).some(r => !r.takenOver && (r.facilities || []).some(f => (f.cityId || 0) === cid));
    if (!anyFac) seedRivalCity(s, cid);
  }
  return s;
}
export function mediaBonus(s: GameState): number { return s.facilities.filter(f => f.kind === 'media').length; }

/** Estimated corporate worth of a rival: cash + 85% of its mapped facilities' build cost. */
export function rivalWorth(s: GameState, r: Rival): number {
  if (r.takenOver) return 0;
  let v = r.cash || 0;
  (r.facilities || []).forEach(f => {
    const opt = ALL_BUILD.find(o => o.kind === f.kind && o.product === f.productId);
    v += opt ? opt.cost * 0.85 : 300000;
  });
  return Math.max(0, Math.round(v));
}
/** Rich list of the player and active rivals sorted by net worth. */
export function companyRankings(s: GameState): { id: string; name: string; emoji: string; worth: number; isPlayer: boolean }[] {
  const list = [{ id: 'player', name: 'You · CapCity Corp', emoji: '🏢', worth: netWorth(s), isPlayer: true }];
  (s.rivals || []).forEach(r => { if (!r.takenOver) list.push({ id: r.id, name: r.name, emoji: r.emoji, worth: rivalWorth(s, r), isPlayer: false }); });
  list.sort((a, b) => b.worth - a.worth);
  return list;
}
