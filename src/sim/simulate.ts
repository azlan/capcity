import { PRODUCTS, P, ALL_BUILD, CITIES, WIN_NET_WORTH, LOAN_RATE, INDUSTRIES } from './data.js';
import { trafficAt, cityOf } from './geo.js';
import { ensurePhase2State, facilityValue, netWorth, supportBonus, mediaBonus, capacityOf, qualityOf, seasonFactorFor, monthName, addToPool, takeFromPool, seedRivalFacility, PRIMARY_FOR } from './state.js';
import { updateStocks } from './stocks.js';
import type { GameState } from './state.js';

// ---------- Daily simulation ----------
function supplyFactorFor(s: GameState, productId: string): number {
  const per = s.supplyByProduct ? s.supplyByProduct[productId] : undefined;
  return per !== undefined ? per : (s.supplyFactor ?? 1);
}
function brandFactor(s: GameState, productId: string): number {
  const b = s.brand[productId];
  return 0.55 + b.awareness / 110 + b.loyalty / 400;
}
function weightOf(price: number, quality: number, brandF: number, elasticity: number, refPrice: number): number {
  return Math.pow(Math.max(0.2, quality) / 62, 0.8)
       * Math.pow(refPrice / Math.max(0.01, price), elasticity)
       * brandF;
}
// Mean-1 triangular daily jitter in [1-spread, 1+spread] (average of 3 uniforms).
function dailyJitter(spread: number): number {
  return 1 + ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2 * spread;
}
// Mon..Sun retail footfall (average exactly 1.0): quiet Mondays, strong Saturdays.
const WEEKDAY_RETAIL = [0.95, 0.97, 0.99, 1.00, 1.03, 1.08, 0.98]; // Mon..Sun, average 1.0 — gentle weekly rhythm

export function simulateDay(s: GameState): void {
  if (s.gameOver) return;
  ensurePhase2State(s);
  s.day += 1;
  const weekday = (((s.day - 1) % 7) + 7) % 7;
  const dayProfitStart = s.cash;

  // trends / macro decay
  Object.keys(s.trends).forEach(k => {
    s.trends[k].daysLeft -= 1;
    if (s.trends[k].daysLeft <= 0) delete s.trends[k];
  });
  s.supplyFactor += (1 - s.supplyFactor) * 0.04;
  if (s.supplyByProduct) Object.keys(s.supplyByProduct).forEach(k => {
    const nf = s.supplyByProduct[k] + (1 - s.supplyByProduct[k]) * 0.04;
    if (Math.abs(nf - 1) < 0.01) delete s.supplyByProduct[k]; else s.supplyByProduct[k] = nf;
  });

  // ---- 0b. Research projects progress (complete at 0 days left) ----
  Object.keys(s.research || {}).forEach(pid => {
    const pr = s.research[pid];
    pr.daysLeft -= 1;
    if (pr.daysLeft <= 0) {
      s.tech[pid] = pr.targetLevel;
      delete s.research[pid];
      s.notices.push({ text: '🔬 Research breakthrough: ' + P[pid].name + ' is now Lv' + pr.targetLevel + ' (+quality, cheaper production).', kind: 'good' });
    }
  });

  // ---- 1. Primary production ----
  s.facilities.filter(f => f.kind === 'primary').forEach(f => {
    const cap = capacityOf(s, f);
    let qty = cap * seasonFactorFor(f.productId!, s.day) * (1 + 0.06 * f.up.automation) * dailyJitter(0.07); // weather / yield variation
    if (typeof f.reserve === 'number' && isFinite(f.reserve)) {
      qty = Math.min(qty, f.reserve);
      f.reserve -= qty;
      if (f.reserve <= 0) {
        f.depleted = true;
        if (!f._depletedNotified) {
          f._depletedNotified = true;
          s.notices.push({ text: '⛏️ Your ' + f.type + ' (' + (CITIES[f.cityId||0].name) + ' ' + f.x + ',' + f.y + ') ran out of ' + P[f.productId!].name + '! Sell it or buy on the market.', kind: 'bad' });
        }
      }
    }
    qty = Math.floor(qty);
    f.lastProduced = qty; f.producedTotal += qty;
    f.lastQuality = qualityOf(s, f, P[f.productId!].baseQuality);
    addToPool(s, f.productId!, qty, P[f.productId!].wholesale * 0.45, f.lastQuality);
  });

  // ---- 2. Factories ----
  s.facilities.filter(f => f.kind === 'factory').forEach(f => {
    const p = P[f.productId!];
    const want = capacityOf(s, f) * dailyJitter(0.06); // daily run-rate (staffing, downtime, rush orders)
    // how much can we make from pool + (optionally) market?
    let limiting = want, inputCostTotal = 0, inputQualitySum = 0, inputQtySum = 0, bought = 0;
    Object.keys(p.recipe!.inputs).forEach(inp => {
      const per = p.recipe!.inputs[inp];
      const availPool = s.pool[inp].qty;
      let canMake = availPool / per;
      let needShort = Math.max(0, want * per - availPool);
      if (f.buyMarket && needShort > 0) {
        const unitPrice = P[inp].wholesale * supplyFactorFor(s, inp) * 1.05 * cityOf(f).marketFactor;
        const buyQty = Math.min(needShort, Math.floor(Math.max(0, s.cash) / unitPrice));
        if (buyQty > 0) {
          s.cash -= buyQty * unitPrice;
          bought += buyQty;
          addToPool(s, inp, buyQty, unitPrice, 55);
          canMake = Math.min(want, (availPool + buyQty) / per);
          f.lastBoughtMarket = buyQty;
        } else { f.lastBoughtMarket = 0; }
      } else { f.lastBoughtMarket = 0; }
      limiting = Math.min(limiting, Math.floor(canMake));
    });
    const make = Math.max(0, limiting);
    if (make > 0) {
      Object.keys(p.recipe!.inputs).forEach(inp => {
        const per = p.recipe!.inputs[inp];
        const slot = s.pool[inp];
        inputCostTotal += slot.avgCost * per * make;
        inputQualitySum += slot.quality * per * make; inputQtySum += per * make;
        takeFromPool(s, inp, per * make);
      });
      const inQ = inputQtySum > 0 ? inputQualitySum / inputQtySum : null;
      f.lastQuality = qualityOf(s, f, inQ);
      const techLvl = (s.tech && s.tech[f.productId!]) || 0;
      if (cityOf(f).shipRate > 0) s.cash -= Math.min(inputCostTotal * cityOf(f).shipRate, Math.max(0, s.cash)); // intercity shipping on inputs (never forced below zero)
      const unitCost = (inputCostTotal * (1 + cityOf(f).shipRate)) / make + p.recipe!.opCost * (1 - 0.05 * techLvl);
      addToPool(s, f.productId!, make, unitCost, f.lastQuality);
      f.lastProduced = make; f.producedTotal += make;
    } else { f.lastProduced = 0; }
  });

  // ---- 3. Stores: automation price nudge + restock ----
  s.facilities.filter(f => f.kind === 'store' && f.up.automation > 0 && s.day % 5 === 0).forEach(f => {
    const ref = P[f.productId!].refPrice;
    if (f.stockoutDays >= 3) f.price = Math.min(ref * 1.6, f.price * 1.04);
    else if (f.lastSold < capacityOf(s, f) * 0.35 && f.stockQty > 100) f.price = Math.max(ref * 0.6, f.price * 0.98);
  });
  s.facilities.filter(f => f.kind === 'store').forEach(f => {
    const cap = capacityOf(s, f);
    const target = cap * 2.2; // ~2 days of stock at current capacity (no absolute ceiling: maxed stores must be able to sell >1500/day)
    let need = Math.max(0, target - f.stockQty);
    if (need > 0) {
      const fromPool = takeFromPool(s, f.productId!, need);
      if (fromPool > 0) {
        const slot = s.pool[f.productId!];
        const total = f.stockQty + fromPool;
        f.stockCost = (f.stockCost * f.stockQty + slot.avgCost * fromPool) / total;
        f.stockQuality = (f.stockQuality * f.stockQty + slot.quality * fromPool) / total;
        f.stockQty = total; need -= fromPool;
        if (cityOf(f).shipRate > 0) s.cash -= Math.min(fromPool * P[f.productId!].wholesale * cityOf(f).shipRate, Math.max(0, s.cash)); // shipped in from HQ warehouse
      }
      if (need > 0 && f.buyMarket) {
        const unitPrice = P[f.productId!].wholesale * supplyFactorFor(s, f.productId!) * 1.05 * cityOf(f).marketFactor;
        const buyQty = Math.floor(need);
        if (buyQty > 0 && s.cash > buyQty * unitPrice) {
          s.cash -= buyQty * unitPrice;
          const total = f.stockQty + buyQty;
          f.stockCost = (f.stockCost * f.stockQty + unitPrice * buyQty) / total;
          f.stockQuality = (f.stockQuality * f.stockQty + 57 * buyQty) / total;
          f.stockQty = total;
          f.lastBoughtMarket = buyQty;
        }
      }
    }
  });

  // ---- 4. Sales (demand allocation vs rivals) ----
  let daySales = 0, dayCOGS = 0;
  const supportAd = supportBonus(s, 'Ad Agency');
  const mediaCount = mediaBonus(s);
  PRODUCTS.filter(p => p.tier === 'finished').forEach(p => {
    const playerBrandAdj = brandFactor(s, p.id) * (1 + supportAd * 0.06 + mediaCount * 0.05);
    let soldHere = 0, aggPlayerW = 0, aggTotalW = 0, aggSold = 0, aggDemand = 0;
    for (let cid = 0; cid < CITIES.length; cid++) {
      if (cid >= (s.citiesUnlocked || 1)) continue;
      const city = CITIES[cid];
      let citySold = 0;
      const stores = s.facilities.filter(f => f.kind === 'store' && f.productId! === p.id && (f.cityId || 0) === cid);
      let cityDemand = p.demand * s.macro * seasonFactorFor(p.id, s.day) * city.demand;
      if (cid === 2 && (p.id === 'autos' || p.id === 'electronics')) cityDemand *= 1.35; // Hillcrest loves big-ticket
      if (s.trends[p.id]) cityDemand *= s.trends[p.id].factor;
      cityDemand *= 1 + (s.day - 1) * 0.0004; // slow city growth
      cityDemand *= WEEKDAY_RETAIL[weekday] * dailyJitter(0.10); // weekly rhythm + daily market shock
      let rivalWeight = 0;
      s.rivals.forEach(r => {
        if (r.takenOver) return;
        const rp = r.products[p.id];
        if (!rp) return;
        const mapStores = (r.facilities || []).filter(f => f.kind === 'store' && f.productId === p.id && (f.cityId || 0) === cid).length;
        rivalWeight += weightOf(rp.price, rp.quality, 0.55 + rp.brand / 110, p.elasticity, p.refPrice) * rp.strength * (0.25 * city.rivalFactor + mapStores);
      });
      let playerWeight = 0;
      const storeWeights = stores.map(f => {
        const w = weightOf(f.price, f.stockQuality, playerBrandAdj, p.elasticity, p.refPrice) * f.traffic * (f.stockQty > 0 ? 1 : 0);
        playerWeight += w;
        return w;
      });
      const totalW = rivalWeight + playerWeight;
      aggPlayerW += playerWeight; aggTotalW += totalW;
    stores.forEach((f, i) => {
      const share = totalW > 0 ? storeWeights[i] / totalW : 0;
      let want = cityDemand * share * dailyJitter(0.04); // per-store footfall / conversion today
      const cap = capacityOf(s, f) * dailyJitter(0.05); // effective throughput varies (staffing, queues, deliveries)
      want = Math.min(want, cap);
      const sold = Math.floor(Math.min(want, f.stockQty));
      f.lastSold = sold; f.lastShare = cityDemand > 0 ? Math.round(sold / cityDemand * 1000) / 10 : 0;
      if (sold > 0) {
        const revenue = sold * f.price;
        const cogs = sold * f.stockCost;
        f.stockQty -= sold;
        f.soldTotal += sold; f.profitTotal += (revenue - cogs);
        f.lastProfit = revenue - cogs;
        s.cash += revenue;
        daySales += revenue; dayCOGS += cogs; soldHere += sold; citySold += sold;
        if (sold >= 8) s.salePops.push({ facilityId: f.id, amount: revenue, units: sold });
        // loyalty grows when quality matches price
        const b = s.brand[p.id];
        b.loyalty = Math.max(0, Math.min(100, b.loyalty + (f.stockQuality - 55) * 0.002 + (p.refPrice / f.price - 1) * 0.4));
      } else {
        f.lastProfit = 0;
        if (f.stockQty <= 0) f.stockoutDays += 1;
      }
      if (f.stockQty > 0) f.stockoutDays = 0;
      // advertising builds awareness
      const adLvl = f.up.advertising;
      if (adLvl > 0) {
        const b = s.brand[p.id];
        b.awareness = Math.min(100, b.awareness + adLvl * 0.55 * (1 + mediaCount * 0.18) + sold * 0.004);
      }
    });
      aggSold += citySold; aggDemand += cityDemand;
    } // end city loop
    if (!s.productStats[p.id]) s.productStats[p.id] = { sold: 0, share: 0 };
    s.productStats[p.id].sold += soldHere;
    s.productStats[p.id].share = aggDemand > 0 ? Math.round(aggSold / aggDemand * 100) : 0;
  });

  // brand decay & support agency awareness
  PRODUCTS.forEach(p => {
    const b = s.brand[p.id];
    b.awareness = Math.max(4, Math.min(100, b.awareness - 0.06 + supportAd * 0.05 + mediaCount * 0.04));
  });

  // ---- 4b. Media & real-estate income ----
  s.facilities.forEach(f => {
    const opt = ALL_BUILD.find(o => o.type === f.type && o.product === f.productId!);
    if (!opt) return;
    if (f.kind === 'media') {
      const fluct = 0.92 + ((s.day + f.x * 3 + f.y) % 7) * 0.02;
      const rev = opt.revenueBase! * s.macro * cityOf(f).demand * (1 + 0.35 * f.up.capacity + 0.2 * f.up.quality) * fluct;
      f.lastMediaRevenue = Math.round(rev); f.producedTotal += 1;
      s.cash += rev; s.mediaRevenueTotal = (s.mediaRevenueTotal || 0) + rev;
    } else if (f.kind === 'realestate') {
      f.ageDays = (f.ageDays || 0) + 1;
      const occ = 0.86 + 0.12 * Math.sin(s.day / 9 + f.x + f.y);
      const rev = opt.capacity * opt.rentPerDay! * trafficAt(f.x, f.y, f.cityId || 0) * cityOf(f).demand * s.macro
        * (1 + 0.35 * f.up.capacity + 0.15 * f.up.quality) * occ;
      f.lastRent = Math.round(rev); f.producedTotal += opt.capacity;
      s.cash += rev; s.rentRevenueTotal = (s.rentRevenueTotal || 0) + rev;
    }
  });

  // ---- 5. Upkeep, ads, interest ----
  let upkeep = 0;
  s.facilities.forEach(f => {
    const opt = ALL_BUILD.find(o => o.type === f.type && o.product === f.productId!);
    let u = opt ? opt.upkeep : 100;
    u *= (1 + 0.12 * (f.up.capacity + f.up.quality + f.up.automation)) * dailyJitter(0.04); // utilities, repairs and overtime vary day to day
    u += f.up.advertising * 110; // ad spend
    upkeep += u;
  });
  upkeep += supportBonus(s, 'R&D Lab') * 0; // already in upkeep
  s.cash -= upkeep;
  if (s.debt > 0) {
    const interest = s.debt * LOAN_RATE / 365;
    s.cash -= interest;
    if (s.cash < 0) s.cash -= 0; // handled by bankruptcy check
  }

  const dayProfit = s.cash - dayProfitStart;
  s.stats.lastDayProfit = Math.round(dayProfit);
  s.stats.lastDaySales = Math.round(daySales);
  s.stats.totalSales += daySales;
  s.stats.totalProfit += dayProfit;
  s.stats.unitsSold += s.facilities.reduce((a, f) => a + (f.lastSold || 0), 0);
  s.stats.bestDayProfit = Math.max(s.stats.bestDayProfit, Math.round(dayProfit));

  // ---- 6. Rivals adapt (weekly-ish) ----
  if (s.day % 7 === 0) {
    s.rivals.forEach(r => {
      if (r.takenOver) return;
      PRODUCTS.filter(p => p.tier === 'finished').forEach(p => {
        const rp = r.products[p.id];
        if (r.personality === 'Price-cutter') rp.price *= 0.97 + Math.random() * 0.04;
        else if (r.personality === 'Innovator') { rp.quality = Math.min(95, rp.quality + Math.random() * 2); rp.price *= 1.01; }
        else { rp.brand = Math.min(100, rp.brand + 1.2); rp.price *= 1.005; } // monopolist brand machine
        rp.price = Math.max(p.refPrice * 0.55, Math.min(p.refPrice * 1.5, rp.price));
        if (Math.random() < 0.25) rp.brand = Math.min(100, rp.brand + 2);
      });
      // Land race: weekly profit from mapped stores, then (every ~3 weeks) claim another plot.
      let income = 0;
      (r.facilities || []).forEach(f => {
        if (f.kind === 'store' && f.productId && P[f.productId]) income += P[f.productId].demand * P[f.productId].refPrice * 0.032 * s.macro;
      });
      income -= (r.facilities || []).length * 750;
      r.cash = (r.cash || 0) + income * 7;
      const weekIdx = Math.floor(s.day / 7);
      const ri = s.rivals.indexOf(r);
      if ((weekIdx + ri) % 3 === 0) {
        const cid = (weekIdx + ri) % (s.citiesUnlocked || 1);
        const pattern: ('store' | 'factory' | 'primary')[] = ['store', 'factory', 'primary', 'store'];
        const kind = pattern[(r.facilities?.length || 0) % 4];
        const playerStores = s.facilities.filter(f => f.kind === 'store' && (f.cityId || 0) === cid).sort((a, b) => b.soldTotal - a.soldTotal);
        const contest = playerStores[0]?.productId;
        const specProducts = (r.specialty && INDUSTRIES[r.specialty]) ? INDUSTRIES[r.specialty].products : ['bread', 'electronics', 'apparel'].filter((_, ix) => ix === ri % 3);
        const specialtyPick = specProducts[(r.facilities?.length || 0) % specProducts.length];
        const chosen = (contest && Math.random() < 0.25) ? contest : specialtyPick; // mostly their industry, sometimes contest yours
        const product = kind === 'primary' ? (PRIMARY_FOR[chosen] || chosen) : chosen;
        const opt = ALL_BUILD.find(o => o.kind === kind && o.product === product);
        const cityCount = (r.facilities || []).filter(f => (f.cityId || 0) === cid).length;
        if (opt && cityCount < 30 && r.cash >= opt.cost * 1.3) seedRivalFacility(s, r, cid, kind, product); // per-city cap keeps the land race from saturating the map over years
      }
    });
  }

  // ---- 7. Random events ----
  if (s.day > 12 && Math.random() < 0.035) triggerEvent(s);

  // ---- 8. Stocks, milestones / end conditions ----
  updateStocks(s);
  checkMilestones(s);
  if (s.cash < -500000) { // bankruptcy threshold, rescaled economy
    s.gameOver = true;
    s.notices.push({ text: '💸 BANKRUPT! The creditors shut you down on Day ' + s.day + '. Final net worth: $' + Math.round(netWorth(s)).toLocaleString() + '. Try again — integrate early, advertise, and watch cash flow.', kind: 'bad' });
  }
  if (!s.won && netWorth(s) >= WIN_NET_WORTH) {
    s.won = true;
    s.notices.push({ text: '🏆 TYCOON! Net worth $250M reached on Day ' + s.day + ' (' + monthName(s.day) + '). Keep playing in sandbox mode or start a faster run!', kind: 'good' });
  }
}

function triggerEvent(s: GameState): void {
  const finished = PRODUCTS.filter(p => p.tier === 'finished');
  const roll = Math.random();
  if (roll < 0.30) {
    const p = finished[Math.floor(Math.random() * finished.length)];
    s.trends[p.id] = { factor: 1.30, daysLeft: 25 };
    s.notices.push({ text: '📈 Trend alert: ' + p.name + ' demand is SURGING (+30% for ~25 days). Stock up!', kind: 'good' });
  } else if (roll < 0.50) {
    const boom = Math.random() < 0.5;
    s.macro = boom ? 1.12 : 0.90;
    s.macroLabel = boom ? 'Consumer boom!' : 'Recession bites…';
    s.notices.push({ text: boom ? '🎉 Consumer boom! Spending +12% across the city.' : '🌧️ Recession: consumer spending −10%. Cut prices or ride it out.', kind: boom ? 'good' : 'bad' });
  } else if (roll < 0.72) {
    const raw = PRODUCTS.filter(p => p.tier === 'raw');
    const p = raw[Math.floor(Math.random() * raw.length)];
    if (!s.supplyByProduct) s.supplyByProduct = {};
    s.supplyByProduct[p.id] = 1.45; s.supplyLabel = p.name + ' shortage';
    s.notices.push({ text: '🚚 Supply shock: ' + p.name + ' wholesale prices +45% (own production is now gold).', kind: 'bad' });
  } else if (roll < 0.88) {
    const p = finished[Math.floor(Math.random() * finished.length)];
    const actives = s.rivals.filter(v => !v.takenOver);
    const r = actives.length ? actives[Math.floor(Math.random() * actives.length)] : null;
    if (!r) return;
    r.products[p.id].price *= 0.82;
    s.notices.push({ text: '⚔️ Price war! ' + r.name + ' slashed ' + p.name + ' prices. Your share may dip — respond or out-quality them.', kind: 'bad' });
  } else {
    const p = finished[Math.floor(Math.random() * finished.length)];
    s.trends[p.id] = { factor: 1.15, daysLeft: 20 };
    s.notices.push({ text: '📰 Local news: city loves ' + p.name + ' right now (+15%).', kind: 'good' });
  }
}

function milestone(s: GameState, id: string, text: string, reward: number): void {
  if (s.milestonesDone[id]) return;
  s.milestonesDone[id] = true;
  s.cash += reward;
  s.notices.push({ text: '🎯 ' + text + '  (+$' + reward.toLocaleString() + ' reward)', kind: 'good' });
}
function checkMilestones(s: GameState): void {
  const has = kind => s.facilities.some(f => f.kind === kind);
  if (s.facilities.some(f => f.kind === 'store' && f.soldTotal > 0)) milestone(s, 'first_sale', 'First sale made! You are officially in business.', 20000);
  if (s.stats.totalSales > 250000) milestone(s, 'sales25k', '$250k in lifetime sales.', 50000);
  if (has('factory') && s.facilities.some(f => f.kind === 'factory' && f.producedTotal > 200)) milestone(s, 'factory', 'Your factory is humming (200+ units made).', 80000);
  if (has('primary')) milestone(s, 'integrated', 'Vertical integration started: you own production of raw materials!', 80000);
  if (s.facilities.some(f => (f.lastShare || 0) >= 30)) milestone(s, 'share30', '30% market share in a product. The giants noticed you.', 150000);
  if (netWorth(s) >= 48000000) milestone(s, 'nw12', 'Net worth $48M — a serious corporation now.', 1000000);
  if (s.stats.bestDayProfit >= 80000) milestone(s, 'bigday', 'Best day profit $80k+. Money is compounding.', 200000);
  if (s.facilities.length >= 8) milestone(s, 'fleet8', '8 facilities operating. Time for a second look at automation (COO upgrades).', 120000);
  if (s.facilities.some(f => f.kind === 'media')) milestone(s, 'media1', 'Media empire started! Your brands get a halo boost and the station earns daily.', 150000);
  if (s.facilities.some(f => f.kind === 'realestate')) milestone(s, 'property1', 'First property collecting rent. Passive income unlocked!', 150000);
  if (Object.values(s.tech || {}).some(v => v >= 1)) milestone(s, 'research1', 'First research breakthrough complete. Quality up, costs down.', 100000);
  if (s.facilities.some(f => (f.cityId || 0) > 0)) milestone(s, 'city2', 'Multi-city operator! Watch shipping costs on inland facilities.', 200000);
  if ((s.rivals || []).some(r => r.sharesOwned > 0)) milestone(s, 'stock1', 'First rival shares bought. Own 50%+ to unlock a hostile takeover!', 150000);
  if ((s.rivals || []).some(r => r.takenOver)) milestone(s, 'takeover1', 'TAKEOVER complete. One fewer giant to fight!', 600000);
}

// ---------- Quest helper for UI ----------
export interface Quest { id: string; text: string; done: boolean; final?: boolean }
export function questList(s: GameState): Quest[] {
  const hasStore = s.facilities.some(f => f.kind === 'store');
  const hasFactory = s.facilities.some(f => f.kind === 'factory');
  const hasPrimary = s.facilities.some(f => f.kind === 'primary');
  return [
    { id: 'q1', text: 'Build a Store (🏪 tab) on a busy plot', done: hasStore },
    { id: 'q2', text: 'Make your first sale', done: !!s.milestonesDone['first_sale'] },
    { id: 'q3', text: 'Build a Factory to make your own goods', done: hasFactory },
    { id: 'q4', text: 'Integrate: build a Farm / Mine / Forestry', done: hasPrimary },
    { id: 'q5', text: 'Reach $250k lifetime sales', done: s.stats.totalSales > 250000 },
    { id: 'q6', text: 'Hit 30% share in any product', done: Object.values(s.productStats).some(v => v.share >= 30) },
    { id: 'q7', text: 'Net worth $48M', done: netWorth(s) >= 48000000 },
    { id: 'q7b', text: '⭐ Buy a rival’s shares (Stocks panel)', done: (s.rivals || []).some(r => r.sharesOwned > 0 || r.takenOver) },
    { id: 'q7c', text: '⭐ Research any product to Lv1 (Market panel)', done: Object.values(s.tech || {}).some(v => v >= 1) },
    { id: 'q7d', text: '⭐ Own a Media outlet or Property building', done: s.facilities.some(f => f.kind === 'media' || f.kind === 'realestate') },
    { id: 'q7e', text: '⭐ Expand to Portside ($1.5M) or Hillcrest ($3M)', done: (s.citiesUnlocked || 1) > 1 },
    { id: 'q8', text: '🏆 WIN: Net worth $250M' + (s.won ? ' — done!' : ''), done: s.won, final: true },
  ];
}
