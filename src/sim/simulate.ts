import { PRODUCTS, P, ALL_BUILD, CITIES, WIN_NET_WORTH, LOAN_RATE, INDUSTRIES } from './data.js';
import { trafficAt, cityOf } from './geo.js';
import { ensurePhase2State, facilityValue, netWorth, supportBonus, mediaBonus, capacityOf, qualityOf, seasonFactorFor, monthName, addToPool, takeFromPool, seedRivalFacility, PRIMARY_FOR } from './state.js';
import { updateStocks, triggerMarketShock } from './stocks.js';
import type { GameState, PendingEvent } from './state.js';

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

  // ---- 0c. Unresolved decisions expire and take their default option ----
  if (s.pendingEvent && s.day >= s.pendingEvent.expiresDay) resolveEvent(s, s.pendingEvent.defaultOption);

  // ---- 1. Primary production ----
  s.facilities.filter(f => f.kind === 'primary').forEach(f => {
    if (f.offlineDays && f.offlineDays > 0) { f.lastProduced = 0; return; } // offline for repairs
    const cap = capacityOf(s, f);
    let qty = cap * seasonFactorFor(f.productId!, s.day) * (1 + 0.06 * f.up.automation) * dailyJitter(0.07) * (s.strikeDaysLeft > 0 ? 0.5 : 1); // weather / yield variation + strike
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
    if (f.offlineDays && f.offlineDays > 0) { f.lastProduced = 0; return; } // offline for repairs
    const p = P[f.productId!];
    const want = capacityOf(s, f) * dailyJitter(0.06) * (s.strikeDaysLeft > 0 ? 0.5 : 1); // daily run-rate + strike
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
  s.facilities.filter(f => f.kind === 'store' && !(f.offlineDays && f.offlineDays > 0)).forEach(f => {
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
        const w = weightOf(f.price, f.stockQuality, playerBrandAdj, p.elasticity, p.refPrice) * f.traffic * (f.stockQty > 0 ? 1 : 0) * (f.offlineDays && f.offlineDays > 0 ? 0 : 1);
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
  if (s.wageBoostDays > 0) upkeep *= 1.12; // strike settlement wage deal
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

  // ---- 6. Rivals adapt, retaliate and expand (weekly) ----
  if (s.day % 7 === 0) {
    const weekIdx = Math.floor(s.day / 7);
    s.rivals.forEach((r, ri) => {
      if (r.takenOver) return;
      PRODUCTS.filter(p => p.tier === 'finished').forEach(p => {
        const rp = r.products[p.id];
        if (r.personality === 'Price-cutter') rp.price *= 0.97 + Math.random() * 0.04;
        else if (r.personality === 'Innovator') { rp.quality = Math.min(95, rp.quality + Math.random() * 2); rp.price *= 1.01; }
        else { rp.brand = Math.min(100, rp.brand + 1.2); rp.price *= 1.005; } // monopolist brand machine
        rp.price = Math.max(p.refPrice * 0.55, Math.min(p.refPrice * 1.5, rp.price));
        rp.quality = Math.min(96, rp.quality + 0.12); // slow general improvement over the decades
        if (Math.random() < 0.25) rp.brand = Math.min(100, rp.brand + 2);
      });

      // Direct retaliation: the player is eating their specialty market
      if (s.day - (r.lastRetaliateDay || 0) >= 14) {
        const specList = (r.specialty && INDUSTRIES[r.specialty]) ? INDUSTRIES[r.specialty].products : [];
        const threatened = specList.find(pid => {
          const st = s.productStats[pid];
          return st && st.share >= 18 && s.facilities.some(f => f.kind === 'store' && f.productId === pid);
        });
        if (threatened) {
          r.lastRetaliateDay = s.day;
          const rp = r.products[threatened];
          const nm = P[threatened].name;
          const roll = Math.random();
          if (roll < 0.45) {
            rp.price = Math.max(P[threatened].refPrice * 0.55, rp.price * 0.88);
            s.notices.push({ text: '⚔️ ' + r.name + ' hit back: slashed ' + nm + ' prices to defend their home market.', kind: 'bad' });
          } else if (roll < 0.75) {
            rp.brand = Math.min(100, rp.brand + 9);
            rp.quality = Math.min(96, rp.quality + 1.5);
            s.notices.push({ text: '📣 ' + r.name + ' launched an ad blitz for ' + nm + ' to counter your gains.', kind: 'bad' });
          } else {
            const pStores = s.facilities.filter(f => f.kind === 'store' && f.productId === threatened);
            const cid = pStores.length ? (pStores[0].cityId || 0) : 0;
            if (cid < (s.citiesUnlocked || 1) && (r.cash || 0) >= 1500000 && (r.facilities || []).filter(f => (f.cityId || 0) === cid).length < 30) {
              const opened = seedRivalFacility(s, r, cid, 'store', threatened);
              if (opened) s.notices.push({ text: '🏪 ' + r.name + ' opened a ' + nm + ' store in ' + CITIES[cid].name + ' to fight you head-on.', kind: 'bad' });
            }
          }
        }
      }

      // Land race: weekly profit from mapped stores, then (every ~3 weeks) claim another plot.
      let income = 0;
      (r.facilities || []).forEach(f => {
        if (f.kind === 'store' && f.productId && P[f.productId]) income += P[f.productId].demand * P[f.productId].refPrice * 0.032 * s.macro;
      });
      income -= (r.facilities || []).length * 750;
      r.cash = (r.cash || 0) + income * 7;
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
        if (opt && cityCount < 30 && r.cash >= opt.cost * 1.3) {
          const added = seedRivalFacility(s, r, cid, kind, product); // per-city cap keeps the land race from saturating the map over years
          if (added && kind === 'store') s.notices.push({ text: '🏗️ ' + r.name + ' opened a ' + P[product].name + ' store in ' + CITIES[cid].name + '.', kind: 'info' });
        }
      }
    });
  }

  // ---- 7. Random events & decision deck (kept rare on purpose) ----
  if (s.day > 12 && !s.pendingEvent) {
    if (s.day === 45 && s.facilities.length > 0 && s.insuranceDaysLeft <= 0 && (s.lastInsuranceOfferDay || -9999) < 0) tryInsuranceOffer(s);
    else if (Math.random() < 0.005) { if (!tryDecisionEvent(s)) triggerEvent(s); }
  }
  if (s.day > 30 && !s.pendingEvent && s.facilities.length >= 2 && Math.random() < 0.0012) triggerDisaster(s);

  // ---- 7b. Timed statuses (insurance, wage deal, strike, offline repairs) ----
  if (s.insuranceDaysLeft > 0) {
    s.insuranceDaysLeft -= 1;
    if (s.insuranceDaysLeft === 0) s.notices.push({ text: '🛡️ Your disaster insurance policy has expired — you are uninsured again.', kind: 'info' });
  }
  if (s.wageBoostDays > 0) s.wageBoostDays -= 1;
  if (s.strikeDaysLeft > 0) s.strikeDaysLeft -= 1;
  s.facilities.forEach(f => {
    if (f.offlineDays && f.offlineDays > 0) {
      f.offlineDays -= 1;
      if (f.offlineDays === 0) s.notices.push({ text: '🛠️ Repairs complete: your ' + f.type + (f.productId ? ' · ' + P[f.productId].name : '') + ' is back online.', kind: 'good' });
    }
  });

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
  if (Math.random() < 0.12) { triggerMarketShock(s); return; } // global exchange sector shock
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
  } else if (roll < 0.93) {
    const targets = ['cake', 'toys', 'furniture', 'apparel', 'electronics'];
    const pid = targets[Math.floor(Math.random() * targets.length)];
    s.trends[pid] = { factor: 0.80, daysLeft: 60 };
    s.notices.push({ text: '🏛️ New regulation hits ' + P[pid].name + ': demand −20% for ~60 days.', kind: 'bad' });
  } else {
    const p = finished[Math.floor(Math.random() * finished.length)];
    s.trends[p.id] = { factor: 1.15, daysLeft: 20 };
    s.notices.push({ text: '📰 Local news: city loves ' + p.name + ' right now (+15%).', kind: 'good' });
  }
}

// ---------- Decision events, insurance & disasters ----------
const DECISION_COOLDOWN_DAYS = 540; // at most one decision popup every ~1.5 game years
function schedulePendingEvent(s: GameState, ev: Omit<PendingEvent, 'expiresDay'>): void {
  s.pendingEvent = { ...ev, expiresDay: s.day + 14 };
  s.lastDecisionDay = s.day;
  s.notices.push({ text: '❗ Decision needed: ' + ev.title + ' — choose in the popup.', kind: 'info' });
}

function tryInsuranceOffer(s: GameState): boolean {
  const facValue = s.facilities.reduce((a, f) => a + facilityValue(f), 0);
  if (s.insuranceDaysLeft > 0 || facValue < 500000 || s.day - (s.lastInsuranceOfferDay || -9999) < 300) return false;
  if (s.day - (s.lastDecisionDay || -9999) < DECISION_COOLDOWN_DAYS) return false;
  const premium = Math.max(100000, Math.round((facValue * 0.015) / 10000) * 10000);
  s.lastInsuranceOfferDay = s.day;
  schedulePendingEvent(s, {
    id: 'insurance', title: '🛡️ Disaster insurance renewal',
    text: 'Cover all ' + s.facilities.length + ' of your buildings against fire and flood for 360 days for $' + premium.toLocaleString() + '. Insured disasters cost nothing and cause no downtime.',
    options: [
      { id: 'accept', label: 'Buy policy — $' + premium.toLocaleString(), desc: '360 days of cover' },
      { id: 'decline', label: 'Not now', desc: 'You stay uninsured' },
    ],
    defaultOption: 'decline', meta: { premium },
  });
  return true;
}

function tryDecisionEvent(s: GameState): boolean {
  if (s.day - (s.lastDecisionDay || -9999) < DECISION_COOLDOWN_DAYS) return false; // still cooling down from the last decision
  if (tryInsuranceOffer(s)) return true;
  const finished = PRODUCTS.filter(p => p.tier === 'finished');
  const prodCount = s.facilities.filter(f => f.kind === 'factory' || f.kind === 'primary').length;
  if (prodCount >= 3 && s.day > 50 && s.strikeDaysLeft <= 0 && s.wageBoostDays <= 0) {
    schedulePendingEvent(s, {
      id: 'strike', title: '✊ Workers demand a pay rise',
      text: 'Factory and farm staff walked out: accept a 12% wage increase for 90 days, or refuse and production runs at half output for 6 days.',
      options: [
        { id: 'accept', label: 'Accept +12% wages (90 days)', desc: 'Upkeep +12% for 90 days' },
        { id: 'refuse', label: 'Refuse — production halved 6 days', desc: 'Factories and farms run at 50%' },
      ],
      defaultOption: 'accept',
    });
    return true;
  }
  const recallable = finished.find(p => s.productStats[p.id] && s.productStats[p.id].sold > 500 && (s.brand[p.id]?.awareness || 0) > 35 && s.facilities.some(f => f.kind === 'store' && f.productId === p.id));
  if (recallable && Math.random() < 0.6) {
    const cost = 400000 + Math.round((s.brand[recallable.id].awareness * 20000) / 10000) * 10000;
    schedulePendingEvent(s, {
      id: 'recall', title: '📦 Quality scandal: ' + recallable.name,
      text: 'A consumer watchdog claims a batch of your ' + recallable.name + ' is substandard. Recall it quietly for $' + cost.toLocaleString() + ', or deny it and risk the brand.',
      options: [
        { id: 'recall', label: 'Recall batch — $' + cost.toLocaleString(), desc: 'Reputation protected, loyalty +3' },
        { id: 'deny', label: 'Deny allegations', desc: 'Brand awareness −35%, loyalty −40%' },
      ],
      defaultOption: 'deny', meta: { productId: recallable.id, cost },
    });
    return true;
  }
  const endorsed = finished.filter(p => s.facilities.some(f => f.kind === 'store' && f.productId === p.id));
  if (endorsed.length && Math.random() < 0.5) {
    const pid = endorsed[Math.floor(Math.random() * endorsed.length)].id;
    const cost = 600000;
    schedulePendingEvent(s, {
      id: 'endorsement', title: '⭐ Celebrity endorsement offer',
      text: 'A famous star will promote your ' + P[pid].name + ' for $' + cost.toLocaleString() + ' — +25 brand awareness and +5 loyalty.',
      options: [
        { id: 'accept', label: 'Sign deal — $' + cost.toLocaleString(), desc: '+25 awareness, +5 loyalty' },
        { id: 'decline', label: 'Decline', desc: 'No cost' },
      ],
      defaultOption: 'decline', meta: { productId: pid, cost },
    });
    return true;
  }
  return false;
}

/** Fire or flood at one of the player's facilities. Insured = fully covered; otherwise the player chooses repair vs downtime. */
export function triggerDisaster(s: GameState): boolean {
  if (!s.facilities.length) return false;
  const f = s.facilities[Math.floor(Math.random() * s.facilities.length)];
  const cost = Math.max(100000, Math.round((facilityValue(f) * 0.22) / 10000) * 10000);
  const label = f.type + (f.productId ? ' · ' + P[f.productId].name : '');
  const kindWord = Math.random() < 0.5 ? '🔥 Fire' : '🌊 Flood';
  if (s.insuranceDaysLeft > 0) {
    s.notices.push({ text: kindWord + ' at your ' + label + '! 🛡️ Insurance covered $' + cost.toLocaleString() + ' in repairs — no cost, no downtime.', kind: 'good' });
    return true;
  }
  schedulePendingEvent(s, {
    id: 'repair', title: kindWord + ' at your ' + label,
    text: 'Repairs cost $' + cost.toLocaleString() + '. Pay now to reopen today, or wait 10 days (building offline, no repair cost).',
    options: [
      { id: 'pay', label: 'Pay $' + cost.toLocaleString() + ' — repair now', desc: 'Back to full operation immediately' },
      { id: 'wait', label: 'Wait 10 days (offline)', desc: 'No repair cost' },
    ],
    defaultOption: 'wait', meta: { facilityId: f.id, cost },
  });
  return true;
}

/** Apply the player's choice for the current pending decision event. */
export function resolveEvent(s: GameState, optionId: string): { ok: boolean; reason?: string } {
  ensurePhase2State(s);
  const ev = s.pendingEvent;
  if (!ev) return { ok: false, reason: 'No pending decision' };
  const meta = ev.meta || {};
  const opt = ev.options.find(o => o.id === optionId);
  if (!opt) return { ok: false, reason: 'Unknown option' };
  switch (ev.id) {
    case 'insurance': {
      if (optionId === 'accept') {
        const premium = meta.premium || 0;
        if (s.cash < premium) return { ok: false, reason: 'Not enough cash for the premium ($' + premium.toLocaleString() + ')' };
        s.cash -= premium; s.insuranceDaysLeft = 360;
        s.notices.push({ text: '🛡️ Insurance policy active for 360 days — fire and flood repairs are covered.', kind: 'good' });
      } else {
        s.notices.push({ text: '🛡️ Insurance offer declined — you stay uninsured.', kind: 'info' });
      }
      break;
    }
    case 'strike': {
      if (optionId === 'accept') { s.wageBoostDays = 90; s.notices.push({ text: '✊ Strike settled: wages +12% for 90 days.', kind: 'bad' }); }
      else { s.strikeDaysLeft = 6; s.notices.push({ text: '✊ Strike begins: factories and farms run at half output for 6 days.', kind: 'bad' }); }
      break;
    }
    case 'recall': {
      const pid = meta.productId;
      if (optionId === 'recall') {
        const cost = meta.cost || 0;
        if (s.cash < cost) return { ok: false, reason: 'Not enough cash for the recall ($' + cost.toLocaleString() + ')' };
        s.cash -= cost;
        if (pid && s.brand[pid]) s.brand[pid].loyalty = Math.min(100, s.brand[pid].loyalty + 3);
        s.notices.push({ text: '📦 ' + (pid ? P[pid].name : 'Product') + ' recalled — reputation protected.', kind: 'good' });
      } else if (pid && s.brand[pid]) {
        s.brand[pid].awareness = Math.max(4, s.brand[pid].awareness * 0.65);
        s.brand[pid].loyalty = Math.max(0, s.brand[pid].loyalty * 0.6);
        s.notices.push({ text: '📦 Allegations denied — but ' + P[pid].name + ' brand took a hit (awareness −35%, loyalty −40%).', kind: 'bad' });
      }
      break;
    }
    case 'endorsement': {
      if (optionId === 'accept') {
        const cost = meta.cost || 0;
        if (s.cash < cost) return { ok: false, reason: 'Not enough cash ($' + cost.toLocaleString() + ')' };
        const pid = meta.productId;
        s.cash -= cost;
        if (pid && s.brand[pid]) { s.brand[pid].awareness = Math.min(100, s.brand[pid].awareness + 25); s.brand[pid].loyalty = Math.min(100, s.brand[pid].loyalty + 5); }
        s.notices.push({ text: '⭐ Endorsement deal signed for ' + (pid ? P[pid].name : 'your product') + ' — brand boosted!', kind: 'good' });
      } else {
        s.notices.push({ text: '⭐ Endorsement offer declined.', kind: 'info' });
      }
      break;
    }
    case 'repair': {
      const f = s.facilities.find(v => v.id === meta.facilityId);
      if (optionId === 'pay' && f) {
        const cost = meta.cost || 0;
        if (s.cash < cost) { f.offlineDays = 10; s.notices.push({ text: '🛠️ Could not afford repairs — ' + f.type + ' will be offline for 10 days.', kind: 'bad' }); }
        else { s.cash -= cost; s.notices.push({ text: '🛠️ Repairs paid for ' + f.type + ' — fully operational.', kind: 'good' }); }
      } else if (f) {
        f.offlineDays = 10;
        s.notices.push({ text: '🛠️ ' + f.type + ' offline for 10 days while awaiting repairs.', kind: 'bad' });
      }
      break;
    }
  }
  s.pendingEvent = null;
  return { ok: true };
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
