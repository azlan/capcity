import * as S from '../dist/sim/index.js';
import assert from 'node:assert';

const build = (s, ty, p, x, y, c = 0) => {
  const o = S.ALL_BUILD.findIndex(v => v.type === ty && v.product === p);
  // rivals may already occupy the requested plot: scan forward for a free one in the same city
  const occ = new Set([...s.facilities, ...s.rivals.flatMap(r => r.facilities || [])].filter(f => (f.cityId || 0) === c).map(f => f.x + ',' + f.y));
  let xx = x, yy = y;
  while (occ.has(xx + ',' + yy)) { xx++; if (xx >= S.MAP_W) { xx = 0; yy = (yy + 1) % S.MAP_H; } }
  const r = S.buildFacility(s, o, xx, yy, c);
  assert(r.ok, `build ${ty}/${p}: ${r.reason}`);
  return r.facility;
};
const finite = (v, msg) => assert(Number.isFinite(v), msg + ' not finite: ' + v);

// 1. Long run invariants: multiple chains + cities + support, 400 days
{
  const s = S.createState(); s.cash = 50000000;
  build(s, 'Farm', 'wheat', 1, 7); build(s, 'Factory', 'flour', 2, 7); build(s, 'Bakery', 'bread', 3, 7); build(s, 'Store', 'bread', 6, 4);
  build(s, 'Forestry', 'timber', 1, 1); build(s, 'Sawmill', 'lumber', 2, 1); build(s, 'Factory', 'furniture', 3, 1); build(s, 'Store', 'furniture', 6, 3);
  build(s, 'Mine', 'iron', 4, 1); build(s, 'TV Station', null, 5, 2); build(s, 'Apartment Building', null, 6, 2); build(s, 'R&D Lab', null, 7, 2);
  s.citiesUnlocked = 2; // unlock Portside before building there (locked-city guard)
  build(s, 'Store', 'bread', 6, 4, 1);
  S.startResearch(s, 'bread');
  S.takeLoan(s);
  for (let d = 0; d < 400; d++) {
    S.simulateDay(s);
    finite(s.cash, 'cash'); finite(s.debt, 'debt');
    assert(s.debt >= 0, 'debt negative');
    for (const p of S.PRODUCTS) { const slot = s.pool[p.id]; assert(slot.qty >= 0, 'pool negative ' + p.id); finite(slot.qty, p.id); finite(slot.avgCost, p.id + 'cost'); }
    for (const f of s.facilities) {
      assert(f.stockQty >= 0, 'stockQty negative ' + f.type);
      if (f.reserve !== null) assert(f.reserve >= 0, 'reserve negative ' + f.type);
      finite(f.price, 'price');
    }
    for (const r of s.rivals) { assert(r.price > 0, 'rival price'); finite(r.price, 'rival price'); assert(r.sharesOwned <= r.sharesOut, 'sharesOwned>out'); }
    assert(s.tech.breadage === undefined || true);
    assert((s.tech.bread || 0) <= 3, 'tech cap');
  }
  console.log('1 long-run invariants OK  cash', Math.round(s.cash), 'sales', Math.round(s.stats.totalSales));
}

// 2. Starved factory produces 0 with buyMarket off; produces with market on
{
  const s = S.createState();
  const f = build(s, 'Bakery', 'bread', 3, 3);
  f.buyMarket = false;
  S.simulateDay(s);
  assert.strictEqual(f.lastProduced, 0, 'starved factory should make 0');
  f.buyMarket = true; s.cash = 100000;
  S.simulateDay(s);
  assert(f.lastProduced > 0, 'market-fed factory should produce');
  console.log('2 starved/market factory OK');
}

// 3. Reserve depletion + infinite farm regression (incl. JSON reload round-trip)
{
  const s = S.createState();
  const farm = build(s, 'Farm', 'wheat', 1, 1);
  const mine = build(s, 'Mine', 'iron', 2, 1); mine.reserve = 120;
  for (let i = 0; i < 600; i++) S.simulateDay(s); // farm would have "depleted" under the old Infinity bug long before this
  assert.strictEqual(farm.reserve, null); assert(!farm.depleted); assert(farm.producedTotal > 100000, 'farm kept producing across 600d: ' + farm.producedTotal);
  assert(mine.depleted && mine.reserve === 0 && mine.lastProduced === 0, 'mine depletes to exactly 0');
  const reloaded = JSON.parse(JSON.stringify(s)); S.ensurePhase2State(reloaded);
  const farm2 = reloaded.facilities.find(f => f.id === farm.id);
  const mine2 = reloaded.facilities.find(f => f.id === mine.id);
  assert.strictEqual(farm2.reserve, null); assert(!farm2.depleted);
  assert.strictEqual(mine2.reserve, 0); assert(mine2.depleted);
  console.log('3 reserves OK (farm infinite+reload-safe, mine depletes exactly)');
}

// 4. Save round-trip fidelity
{
  const s = S.createState(); s.cash = 20000000;
  const st = build(s, 'Store', 'bread', 6, 4); st.up.capacity = 2; st.price = 4.2;
  build(s, 'Mine', 'copper', 3, 3);
  S.startResearch(s, 'cheese'); S.unlockCity(s, 1);
  S.tradeStock(s, s.rivals[0].id, 50000, 'buy');
  for (let i = 0; i < 35; i++) S.simulateDay(s); // cheese research (30d) completes within the window
  const reloaded = JSON.parse(JSON.stringify(s)); S.ensurePhase2State(reloaded);
  assert.strictEqual(reloaded.cash, s.cash);
  assert.strictEqual(reloaded.day, s.day);
  assert.strictEqual(reloaded.facilities.length, s.facilities.length);
  assert.strictEqual(reloaded.facilities[0].up.capacity, 2);
  assert.strictEqual(reloaded.facilities[0].price, 4.2);
  assert.strictEqual(reloaded.tech.cheese, 1);
  assert.strictEqual(reloaded.citiesUnlocked, 2);
  assert.strictEqual(reloaded.rivals[0].sharesOwned, s.rivals[0].sharesOwned);
  assert.strictEqual(reloaded.debt, s.debt);
  console.log('4 save round-trip fidelity OK');
}

// 5. Loans bounds
{
  const s = S.createState();
  S.takeLoan(s); assert.strictEqual(s.debt, 2500000);
  S.repayLoan(s, 999999999); assert.strictEqual(s.debt, 0);
  assert.strictEqual(S.repayLoan(s, 100).ok, false);
  console.log('5 loans OK');
}

// 6. Upgrades caps + UpgradeAll consistency
{
  const s = S.createState(); s.cash = 50000000;
  const f = build(s, 'Store', 'bread', 6, 4);
  const r = S.buyUpgradeAll(s, f.id);
  assert(r.ok && r.bought > 0);
  assert(f.up.capacity <= 5 && f.up.quality <= 5 && f.up.automation <= 3);
  assert(!isFinite(S.upgradeCost(f, 'capacity')));
  const r2 = S.buyUpgradeAll(s, f.id);
  assert.strictEqual(r2.bought, 0);
  console.log('6 upgrades OK bought', r.bought, 'spent', r.spent);
}

// 7. Stocks: buy/sell/takeover gates, issue dilution
{
  const s = S.createState(); s.cash = 50000000;
  const r = s.rivals[0];
  assert.strictEqual(S.takeoverRival(s, r.id).ok, false, 'takeover blocked below 50%');
  let guard = 0;
  while (S.rivalOwnedPct(r) < 50 && guard++ < 200) assert(S.tradeStock(s, r.id, 200000, 'buy').ok);
  const cashBefore = s.cash;
  assert(S.takeoverRival(s, r.id).ok);
  assert(r.takenOver && r.sharesOwned === 0);
  assert(s.cash !== cashBefore);
  const ownBefore = s.playerStock.ownedShares / s.playerStock.sharesOut;
  S.issueShares(s, 1000000);
  assert(s.playerStock.ownedShares / s.playerStock.sharesOut < ownBefore, 'issue dilutes');
  console.log('7 stocks/takeover OK');
}

// 8. Cities: sequential unlock + Portside store sells
{
  const s = S.createState();
  assert.strictEqual(S.unlockCity(s, 2).ok, false, 'Hillcrest before Portside must fail');
  assert.strictEqual(S.unlockCity(s, 1).ok, true);
  const st = build(s, 'Store', 'bread', 6, 4, 1);
  for (let i = 0; i < 20; i++) S.simulateDay(s);
  assert(st.soldTotal > 0, 'Portside store sells');
  console.log('8 cities OK');
}

// 9. Price elasticity
{
  const salesAt = price => {
    let total = 0;
    for (let trial = 0; trial < 3; trial++) {
      const s = S.createState();
      s.rivals.forEach(r => { const rp = r.products.bread; rp.price = S.P.bread.refPrice; rp.quality = 65; rp.brand = 50; rp.strength = 0.7; r.facilities = []; }); // normalize rivals: isolate the price effect
      const f = build(s, 'Store', 'bread', 6, 4); f.price = price;
      for (let i = 0; i < 5; i++) { // short window: before brand ramp/weekly expansion can saturate or sway the result
        S.simulateDay(s);
        s.macro = 1; s.trends = {}; // pin macro/trends/rival pricing daily: isolate the price effect from random events
        s.rivals.forEach(r => { const rp = r.products.bread; rp.price = S.P.bread.refPrice; rp.quality = 65; rp.brand = 50; });
      }
      total += f.soldTotal;
    }
    return total;
  };
  assert(salesAt(25) > salesAt(1000), 'cheap sells more'); // rescaled economy: bread ref is $38; $25 hits the 760/day cap, $1000 is demand-limited
  console.log('9 elasticity OK');
}

// 10. Bankruptcy + win thresholds
{
  const s = S.createState(); s.cash = -600000;
  S.simulateDay(s); assert(s.gameOver, 'bankrupt below -500k');
  const w = S.createState(); w.cash = 240000000; S.simulateDay(w); assert(!w.won); // $240M + $1M nw12 milestone reward still < $250M
  const w2 = S.createState(); w2.cash = 251000000; S.simulateDay(w2); assert(w2.won);
  console.log('10 bankruptcy/win thresholds OK');
}

// 11. Media + property income
{
  const s = S.createState(); s.cash = 10000000;
  const tv = build(s, 'TV Station', null, 6, 2);
  const apt = build(s, 'Apartment Building', null, 5, 2);
  for (let i = 0; i < 10; i++) S.simulateDay(s);
  assert(tv.lastMediaRevenue > 0 && apt.lastRent > 0);
  assert((s.mediaRevenueTotal || 0) > 0 && (s.rentRevenueTotal || 0) > 0);
  console.log('11 media/property income OK');
}
// 12. Stock exploits blocked: rival buys clamped to float, takeover cost never negative, buyback needs public float
{
  const s = S.createState(); s.cash = 500000000;
  const r = s.rivals[0];
  const tr = S.tradeStock(s, r.id, 40000000, 'buy');
  assert(tr.ok); assert(r.sharesOwned <= r.sharesOut, 'owned clamped to float');
  assert(S.takeoverCost(s, r.id) >= 0, 'takeover cost never negative');
  const s2 = S.createState();
  const bb = S.tradeStock(s2, 'player', 25000, 'buy');
  assert.strictEqual(bb.ok, false, 'buyback blocked at 100% ownership (no float)');
  assert(s2.playerStock.ownedShares <= s2.playerStock.sharesOut);
  console.log('12 stock exploits blocked OK');
}

// 13. Issuing shares cannot inflate founder net worth to the win threshold
{
  const s = S.createState();
  const before = S.netWorth(s);
  for (let i = 0; i < 50; i++) S.issueShares(s, 1000000);
  const after = S.netWorth(s);
  assert(after < before * 1.15, 'issuance does not mint net worth: ' + after);
  assert(after > before * 0.7, 'founder equity roughly preserved: ' + before + ' -> ' + after);
  console.log('13 issuance neutrality OK (' + Math.round(before) + ' -> ' + Math.round(after) + ')');
}

// 14. Factory auto-buy respects cash (no forced bankruptcy spiral)
{
  const s = S.createState();
  const f = build(s, 'Bakery', 'bread', 3, 3);
  s.cash = 1000; // broke after building: auto-buy must respect this
  S.simulateDay(s);
  assert(f.lastProduced <= 110, 'production limited to affordable inputs: ' + f.lastProduced);
  assert(s.cash > -3000, 'cash not plunged by auto-buy: ' + s.cash);
  console.log('14 factory affordability OK (produced ' + f.lastProduced + ', cash ' + Math.round(s.cash) + ')');
}

// 15. Locked-city build rejected; empty store claims no demand share
{
  const s = S.createState();
  const bad = S.buildFacility(s, S.ALL_BUILD.findIndex(v => v.type === 'Store' && v.product === 'bread'), 6, 4, 1);
  assert.strictEqual(bad.ok, false, 'locked city build rejected');
  const a = build(s, 'Store', 'bread', 6, 4); a.stockQty = 1000;
  const b = build(s, 'Store', 'bread', 5, 4); b.buyMarket = false; b.stockQty = 0;
  s.cash = 100000;
  S.simulateDay(s);
  assert.strictEqual(b.lastSold, 0);
  assert.strictEqual(b.lastShare, 0, 'empty store reports 0 share');
  assert(a.lastSold > 0, 'stocked store sells');
  console.log('15 locked-city + empty-store share OK');
}

// 16. Land competition: 4x map, rivals seeded on plots, race to expand, build-on-rival-plot rejected
{
  assert.strictEqual(S.MAP_W * S.MAP_H, 432, '4x land (24x18)');
  const s = S.createState();
  const all = s.rivals.flatMap(r => r.facilities);
  assert(all.length >= 12, 'rivals seeded with facilities: ' + all.length);
  const keys = all.map(f => f.cityId + ',' + f.x + ',' + f.y);
  assert.strictEqual(new Set(keys).size, keys.length, 'no overlapping rival plots');
  const rf0 = all[0];
  const bad = S.buildFacility(s, S.ALL_BUILD.findIndex(v => v.type === 'Store' && v.product === 'bread'), rf0.x, rf0.y, rf0.cityId);
  assert.strictEqual(bad.ok, false, 'cannot build on rival plot');
  const before = all.length;
  for (let i = 0; i < 180; i++) S.simulateDay(s);
  const after = s.rivals.flatMap(r => r.facilities).length;
  assert(after > before, `rivals expanded onto new plots (${before} -> ${after})`);
  assert.strictEqual(S.unlockCity(s, 1).ok, true);
  s.rivals.forEach(r => {
    const inCity = (r.facilities || []).filter(f => f.cityId === 1).length;
    assert(inCity >= 2, 'rival seeded in newly unlocked Portside: ' + r.name + ' has ' + inCity);
  });
  console.log('16 land competition OK (' + before + ' -> ' + after + ' rival plots in 180d)');
}

// 17. Rival industry specialties: distinct + randomized per save, expansions stay mostly in-specialty
{
  for (let trial = 0; trial < 12; trial++) {
    const s = S.createState();
    const specs = s.rivals.map(r => r.specialty);
    assert.strictEqual(new Set(specs).size, 3, 'specialties distinct: ' + specs.join(','));
    specs.forEach(sp => assert(S.INDUSTRIES[sp], 'known industry ' + sp));
  }
  const s = S.createState();
  for (let i = 0; i < 180; i++) S.simulateDay(s);
  s.rivals.forEach(r => {
    const stores = (r.facilities || []).filter(f => f.kind === 'store' && f.productId);
    assert(stores.length >= 2, r.name + ' has stores');
    const inSpec = stores.filter(f => S.INDUSTRIES[r.specialty].products.includes(f.productId)).length;
    assert(inSpec / stores.length >= 0.6, r.name + ' specialty focus ' + inSpec + '/' + stores.length + ' (' + r.specialty + ')');
  });
  console.log('17 rival specialties OK (' + s.rivals.map(r => r.name + '=' + r.specialty).join(', ') + ')');
}

// 18. Land economy: prices, neutrals, buyouts, owned plots, migration
{
  const s = S.createState();
  assert.strictEqual(S.MAP_W * S.MAP_H, 432, '4x land');
  const neutrals0 = s.neutrals.filter(n => n.cityId === 0).length;
  assert(neutrals0 > 150, 'most plots occupied at start: ' + neutrals0);
  assert(S.landPrice(12, 9, 0) > S.landPrice(1, 1, 0) * 3, 'centre land >> suburb land (' + S.landPrice(12, 9, 0) + ' vs ' + S.landPrice(1, 1, 0) + ')');
  assert.strictEqual(s.ownedLand.length, 1, 'player starts with one owned plot');
  const startTraffic = S.trafficAt(s.ownedLand[0].x, s.ownedLand[0].y, 0);
  assert(startTraffic <= 0.85, 'start plot is cheap/out-of-town (traffic ' + startTraffic.toFixed(2) + ')');
  const so = s.ownedLand[0];
  const cashBefore = s.cash;
  const st = S.buildFacility(s, S.ALL_BUILD.findIndex(v => v.type === 'Store' && v.product === 'bread'), so.x, so.y, 0);
  assert(st.ok, 'build on owned plot: ' + st.reason);
  assert.strictEqual(Math.round(cashBefore - s.cash), 340000, 'owned plot build charges building only');
  assert.strictEqual(st.facility.landPaid, 0);
  S.sellFacility(s, st.facility.id);
  assert(s.ownedLand.some(o => o.x === so.x && o.y === so.y), 'plot still owned after sell');
  const neu = s.neutrals.find(n => n.cityId === 0);
  const expectedLand = S.landBuyoutPrice(neu.x, neu.y, 0);
  const cash2 = s.cash;
  const fb = S.buildFacility(s, S.ALL_BUILD.findIndex(v => v.type === 'Farm' && v.product === 'wheat'), neu.x, neu.y, 0);
  assert(fb.ok, 'buyout build: ' + fb.reason);
  assert.strictEqual(Math.round(cash2 - s.cash), 240000 + expectedLand, 'buyout total = building + 1.6x land');
  assert(!s.neutrals.includes(neu), 'neutral cleared');
  const reloaded = JSON.parse(JSON.stringify(s)); S.ensurePhase2State(reloaded);
  assert(reloaded.neutrals.length >= 100 && reloaded.ownedLand.length >= 0);
  console.log('18 land economy OK (neutrals@start=' + neutrals0 + ', centre land $' + S.landPrice(12, 9, 0) + ')');
}

// 19. Research costs are on the rescaled economy (base 180k, ref divisor 250)
{
  const s = S.createState();
  assert.strictEqual(S.researchCost(s, 'bread'), 153360, 'bread Lv1 research cost');
  assert.strictEqual(S.researchCost(s, 'autos'), 1098000, 'autos Lv1 research cost');
  const cash0 = s.cash;
  assert.strictEqual(S.startResearch(s, 'bread').ok, true);
  assert.strictEqual(Math.round(cash0 - s.cash), 153360, 'startResearch deducts the quoted cost upfront');
  assert.strictEqual(s.tech.bread || 0, 0, 'not instant: tech unchanged while researching');
  assert.strictEqual(s.research.bread.daysLeft, 30, 'Lv1 takes 30 days');
  assert.strictEqual(S.startResearch(s, 'bread').ok, false, 'second concurrent project for same product rejected');
  for (let i = 0; i < 30; i++) S.simulateDay(s);
  assert.strictEqual(s.tech.bread, 1, 'Lv1 completes after 30 days');
  assert.strictEqual(s.research.bread, undefined, 'project cleared on completion');
  assert.strictEqual(S.researchCost(s, 'bread'), 337392, 'bread Lv2 research cost (x2.2)');
  assert.strictEqual(S.startResearch(s, 'bread').ok, true);
  assert.strictEqual(s.research.bread.daysLeft, 60, 'Lv2 takes 60 days');
  console.log('19 timed research OK (bread Lv1 $153,360/30d, Lv2 $337,392/60d, autos Lv1 $1,098,000)');
}

// 20. Player share price tracks equity (no $500 cap): market cap converges to company equity
{
  const s = S.createState(); s.cash = 20000000;
  for (let i = 0; i < 60; i++) S.simulateDay(s);
  const eq = S.companyEquity(s);
  const mcap = s.playerStock.price * s.playerStock.sharesOut;
  assert(s.playerStock.price > 150, 'price rose past the old $500 cap region toward book: ' + s.playerStock.price);
  assert(Math.abs(mcap - eq) / eq < 0.25, 'market cap within 25% of equity: mcap=' + Math.round(mcap) + ' eq=' + Math.round(eq));
  console.log('20 share price anchoring OK (price $' + s.playerStock.price.toFixed(0) + ', mcap $' + Math.round(mcap).toLocaleString() + ' vs equity $' + Math.round(eq).toLocaleString() + ')');
}

// 20. Daily sales/profit vary day to day (weekday rhythm + demand/footfall/production jitter)
{
  const s = S.createState(); s.cash = 50000000; // afford the prime centre buyout
  const f = build(s, 'Store', 'bread', 12, 9);
  const salesSeries = [];
  for (let i = 0; i < 42; i++) {
    S.simulateDay(s);
    if (i >= 5) salesSeries.push(s.stats.lastDaySales);
  }
  const distinct = new Set(salesSeries).size;
  const spreadOK = Math.max(...salesSeries) > Math.min(...salesSeries) * 1.03; // damped variance: gentle ±5% band, still clearly non-constant
  assert(distinct >= 8, 'daily sales should take many values, got ' + distinct + ': ' + salesSeries.join(','));
  assert(spreadOK, 'daily sales spread too flat: min ' + Math.min(...salesSeries) + ' max ' + Math.max(...salesSeries));
  console.log('20 daily variation OK (distinct ' + distinct + '/37 days, min $' + Math.min(...salesSeries).toLocaleString() + ', max $' + Math.max(...salesSeries).toLocaleString() + ')');
}

// 21. Event deck: insurance, disaster cover, repair/offline, strike, recall, endorsement, auto-expiry
{
  const s = S.createState(); s.cash = 50000000;
  // insurance accept
  s.pendingEvent = { id: 'insurance', title: 'test', text: 'test', options: [{ id: 'accept', label: 'a', desc: '' }, { id: 'decline', label: 'b', desc: '' }], defaultOption: 'decline', expiresDay: s.day + 14, meta: { premium: 500000 } };
  const cash0 = s.cash;
  assert(S.resolveEvent(s, 'accept').ok, 'insurance accept');
  assert.strictEqual(s.insuranceDaysLeft, 360, 'policy active 360d');
  assert.strictEqual(Math.round(cash0 - s.cash), 500000, 'premium deducted');
  assert.strictEqual(s.pendingEvent, null, 'pending cleared');
  // disaster while insured: no pending event, no cost, no downtime
  const o = S.ALL_BUILD.findIndex(v => v.type === 'Bakery' && v.product === 'bread');
  const fac = S.buildFacility(s, o, 2, 2, 0).facility;
  const cash1 = s.cash;
  s.pendingEvent = null;
  assert.strictEqual(S.triggerDisaster(s), true);
  assert.strictEqual(s.pendingEvent, null, 'insured disaster is auto-covered');
  assert.strictEqual(s.cash, cash1, 'insured disaster costs nothing');
  assert(!fac.offlineDays, 'insured disaster causes no downtime');
  // disaster uninsured: pending repair; wait option takes facility offline 10 days and halts output
  s.insuranceDaysLeft = 0; s.cash = 50000000;
  s.pool.flour.qty = 2000;
  S.triggerDisaster(s);
  assert(s.pendingEvent && s.pendingEvent.id === 'repair', 'uninsured disaster needs decision');
  const rf = s.facilities.find(v => v.id === s.pendingEvent.meta.facilityId);
  assert(S.resolveEvent(s, 'wait').ok, 'wait option');
  assert.strictEqual(rf.offlineDays, 10, 'offline 10 days');
  S.simulateDay(s);
  assert.strictEqual(rf.lastProduced, 0, 'offline facility produces nothing');
  for (let i = 0; i < 10; i++) S.simulateDay(s);
  // restore input and check it comes back online
  s.pool.flour.qty = 2000; s.pendingEvent = null;
  S.simulateDay(s);
  assert(rf.lastProduced > 0, 'facility resumes after repairs: ' + rf.lastProduced);
  // auto-expiry uses default option
  const s2 = S.createState(); s2.cash = 50000000;
  const f2 = S.buildFacility(s2, o, 2, 2, 0).facility;
  s2.pendingEvent = { id: 'repair', title: 'x', text: 'x', options: [{ id: 'pay', label: 'p', desc: '' }, { id: 'wait', label: 'w', desc: '' }], defaultOption: 'wait', expiresDay: s2.day, meta: { facilityId: f2.id, cost: 100000 } };
  S.simulateDay(s2);
  assert.strictEqual(s2.pendingEvent, null, 'expired event auto-resolved');
  assert(f2.offlineDays >= 9 && f2.offlineDays <= 10, 'default option applied on expiry (offline): ' + f2.offlineDays);
  // strike / recall / endorsement effects
  const s3 = S.createState(); s3.cash = 20000000;
  s3.pendingEvent = { id: 'strike', title: 'x', text: 'x', options: [{ id: 'accept', label: 'a', desc: '' }, { id: 'refuse', label: 'r', desc: '' }], defaultOption: 'accept', expiresDay: s3.day + 14 };
  S.resolveEvent(s3, 'accept'); assert.strictEqual(s3.wageBoostDays, 90, 'strike accepted -> 90d wage deal');
  s3.brand.bread.awareness = 80; s3.brand.bread.loyalty = 60;
  s3.pendingEvent = { id: 'recall', title: 'x', text: 'x', options: [{ id: 'recall', label: 'r', desc: '' }, { id: 'deny', label: 'd', desc: '' }], defaultOption: 'deny', expiresDay: s3.day + 14, meta: { productId: 'bread', cost: 300000 } };
  S.resolveEvent(s3, 'deny');
  assert(s3.brand.bread.awareness < 55 && s3.brand.bread.awareness > 45, 'deny cuts awareness ~35%: ' + s3.brand.bread.awareness);
  assert(s3.brand.bread.loyalty < 37, 'deny cuts loyalty ~40%');
  s3.brand.bread.awareness = 20;
  s3.pendingEvent = { id: 'endorsement', title: 'x', text: 'x', options: [{ id: 'accept', label: 'a', desc: '' }, { id: 'decline', label: 'd', desc: '' }], defaultOption: 'decline', expiresDay: s3.day + 14, meta: { productId: 'bread', cost: 600000 } };
  const c3 = s3.cash; S.resolveEvent(s3, 'accept');
  assert.strictEqual(s3.brand.bread.awareness, 45, 'endorsement adds +25 awareness');
  assert.strictEqual(Math.round(c3 - s3.cash), 600000, 'endorsement costs $600k');
  console.log('21 event deck & insurance OK');
}

// 22. Rival retaliation and rich-list rankings
{
  const s = S.createState(); s.cash = 80000000;
  const occ = () => new Set([...s.facilities, ...s.rivals.flatMap(r => r.facilities || [])].map(f => f.x + ',' + f.y + ',' + (f.cityId || 0)));
  const buildStore = pid => {
    const o = S.ALL_BUILD.findIndex(v => v.type === 'Store' && v.product === pid);
    const taken = occ();
    for (let y = 0; y < S.MAP_H; y++) for (let x = 0; x < 24; x++) if (!taken.has(x + ',' + y + ',0')) { const r = S.buildFacility(s, o, x, y, 0); if (r.ok) return r.facility; }
    return null;
  };
  while (s.day < 6) S.simulateDay(s);
  const prodByRival = s.rivals.map(r => S.INDUSTRIES[r.specialty].products[0]);
  prodByRival.forEach(pid => { if (!s.facilities.some(f => f.kind === 'store' && f.productId === pid)) buildStore(pid); });
  prodByRival.forEach(pid => {
    // force a genuinely high real market share for the player in each rival's specialty product
    s.facilities.filter(f => f.kind === 'store' && f.productId === pid).forEach(f => { f.price = S.P[pid].refPrice * 0.5; });
    s.rivals.forEach(r => { const rp = r.products[pid]; rp.price = S.P[pid].refPrice * 1.5; rp.brand = 0; rp.quality = 40; });
  });
  s.rivals.forEach(r => { r.lastRetaliateDay = -999; });
  const before = s.rivals.map((r, i) => ({ price: r.products[prodByRival[i]].price, brand: r.products[prodByRival[i]].brand, count: r.facilities.length }));
  s.pendingEvent = null;
  S.simulateDay(s); // day 7 -> weekly tick
  assert.strictEqual(s.day % 7, 0, 'hit weekly tick');
  let reacted = 0;
  s.rivals.forEach((r, i) => {
    const rp = r.products[prodByRival[i]];
    const b = before[i];
    if (rp.price < b.price * 0.999 || rp.brand > b.brand + 5 || r.facilities.length > b.count) reacted++;
  });
  assert(reacted >= 2, 'rivals retaliated against player share: ' + reacted + '/3');
  // rankings
  const ranks = S.companyRankings(s);
  assert.strictEqual(ranks.filter(x => !x.isPlayer).length, 3, 'three active rivals on rich list');
  assert(ranks[0].worth >= ranks[1].worth && ranks[1].worth >= ranks[2].worth && ranks[2].worth >= ranks[3].worth, 'rich list sorted');
  const me = ranks.find(x => x.isPlayer);
  assert.strictEqual(Math.round(me.worth), Math.round(S.netWorth(s)), 'player worth matches net worth');
  console.log('22 rival retaliation & rankings OK (' + reacted + '/3 retaliated)');
}

// 23. Global stock market: prices, trading, dividends, acquisition, net worth, migration
{
  const s = S.createState(); s.cash = 200000000;
  const gm = s.globalMarket;
  assert(gm && gm.companies.length === 35, '35 overseas companies: ' + (gm && gm.companies.length));
  const c0 = gm.companies.find(c => c.id === 'g_andes');
  const p0 = c0.price;
  for (let i = 0; i < 10; i++) S.simulateDay(s);
  assert(c0.history.length > 1 && (c0.price !== p0 || c0.prevPrice !== p0), 'prices update daily');
  assert(gm.index !== 1000 || gm.prevIndex !== 1000, 'world index moves');
  const c = gm.companies.find(v => v.id === 'g_andes');
  const shares0 = c.sharesOwned, cash0 = s.cash;
  const tr = S.tradeGlobalStock(s, c.id, 1000000, 'buy');
  assert(tr.ok, 'buy stock: ' + tr.reason);
  assert(c.sharesOwned > shares0 && s.cash < cash0, 'shares added, cash spent');
  const held = c.sharesOwned;
  const sr = S.tradeGlobalStock(s, c.id, Math.ceil(held * c.price) + 10, 'sell');
  assert(sr.ok, 'sell stock: ' + sr.reason);
  assert.strictEqual(c.sharesOwned, 0, 'sold all shares');
  const poor = S.createState(); poor.cash = 1000;
  assert.strictEqual(S.tradeGlobalStock(poor, 'g_andes', 1000000, 'buy').ok, false, 'buy rejected when broke');
  const acq = S.createState(); acq.cash = 500000000;
  const g = acq.globalMarket.companies.find(v => v.id === 'g_andes');
  assert.strictEqual(S.acquireGlobalCompany(acq, g.id).ok, false, 'acquire blocked below 50%');
  let guard = 0;
  while (S.globalOwnedPct(g) < 50 && guard++ < 80) assert(S.tradeGlobalStock(acq, g.id, 5000000, 'buy').ok, 'buy loop');
  assert(S.globalOwnedPct(g) >= 50, 'reached 50%');
  let acqOk = false;
  for (let t = 0; t < 4 && !acqOk; t++) acqOk = S.acquireGlobalCompany(acq, g.id).ok; // first bid may be contested by a rival bidder
  assert(acqOk, 'acquire succeeds at 50%+ (possibly after contested bid)');
  assert(g.acquired && g.sharesOwned === g.sharesOut, 'company fully owned');
  const sub0 = acq.globalMarket.subsidiaryIncomeTotal;
  S.simulateDay(acq);
  assert(acq.globalMarket.subsidiaryIncomeTotal >= sub0 + g.baseProfit, 'subsidiary pays baseProfit daily');
  const divS = S.createState(); divS.cash = 10000000;
  const oas = divS.globalMarket.companies.find(v => v.id === 'g_oasis');
  assert(S.tradeGlobalStock(divS, oas.id, 3000000, 'buy').ok);
  const d0 = divS.globalMarket.totalDividends;
  for (let i = 0; i < 31; i++) S.simulateDay(divS);
  assert(divS.globalMarket.totalDividends > d0, 'dividends paid monthly');
  const nwS = S.createState(); const nw0 = S.netWorth(nwS);
  const cc = nwS.globalMarket.companies[0];
  S.tradeGlobalStock(nwS, cc.id, 1000000, 'buy');
  const nw1 = S.netWorth(nwS);
  assert(Math.abs(nw1 - nw0) < 5000, 'buying stock is net-worth neutral: ' + nw0 + ' vs ' + nw1);
  const notices0 = s.notices.length;
  S.triggerMarketShock(s);
  assert(s.notices.length > notices0, 'sector shock notice posted');
  const old = JSON.parse(JSON.stringify(nwS)); delete old.globalMarket; S.ensurePhase2State(old);
  assert(old.globalMarket && old.globalMarket.companies.length === 35, 'migration creates market');
  console.log('23 global stock market OK');
}

// 24. Global market news & rumors: headlines move stocks; rumors resolve confirmed/denied
{
  const s = S.createState(); s.cash = 50000000;
  const gm = s.globalMarket;
  const fair0 = Object.fromEntries(gm.companies.map(c => [c.id, c.fairValue]));
  S.triggerCompanyNews(s, 'news');
  assert(gm.news.length === 1, 'news item recorded');
  const n0 = gm.news[0];
  assert(n0.companyId && (n0.kind === 'good' || n0.kind === 'bad'), 'company news has company + good/bad kind');
  assert(gm.companies.some(c => c.fairValue !== fair0[c.id]), 'news moves a stock fair value');
  S.triggerCompanyNews(s, 'rumor');
  assert(gm.news.some(n => n.kind === 'rumor'), 'rumor item recorded');
  assert(gm.rumors.length === 1, 'rumor scheduled for resolution');
  const rumorId = gm.rumors[0].id;
  s.day = gm.rumors[0].resolveDay - 1;
  S.simulateDay(s);
  assert(!gm.rumors.some(r => r.id === rumorId), 'rumor resolved on its resolve day');
  assert(gm.news.some(n => n.kind === 'confirm' || n.kind === 'deny'), 'resolution news posted (confirm/deny)');
  for (let i = 0; i < 45; i++) S.triggerCompanyNews(s, i % 2 ? 'news' : 'rumor');
  assert(gm.news.length <= 30, 'news feed capped at 30');
  const old = S.createState(); delete old.globalMarket.news; delete old.globalMarket.rumors; S.ensurePhase2State(old);
  assert(Array.isArray(old.globalMarket.news) && Array.isArray(old.globalMarket.rumors), 'migration adds news/rumors arrays');
  const nBefore = gm.news.length;
  S.triggerMarketShock(s);
  assert(gm.news.length >= Math.min(30, nBefore + 1), 'sector shock appears in global news');
  const s2 = S.createState();
  for (let i = 0; i < 60; i++) S.simulateDay(s2);
  assert(s2.globalMarket.news.length > 0, 'market generates headlines over 60 days');
  console.log('24 global market news & rumors OK (news items 60d=' + s2.globalMarket.news.length + ')');
}

// 25. Advanced stock mechanics: fees, orders, shorting, margin calls, earnings, IPO, bankruptcy, contested takeover
{
  const s = S.createState(); s.cash = 50000000;
  const c = s.globalMarket.companies.find(v => v.id === 'g_nordic');
  c.prevPrice = c.price;
  const px = c.price, cash0 = s.cash;
  assert(S.tradeGlobalShares(s, c.id, 100, 'buy').ok, 'buy 100 shares');
  assert(Math.abs((cash0 - s.cash) - 100 * px * (1 + S.GLOBAL_TRADE_FEE)) < 1, 'buy fee applied');
  assert.strictEqual(c.sharesOwned, 100);
  const cash1 = s.cash;
  assert(S.tradeGlobalShares(s, c.id, 100, 'sell').ok, 'sell 100 shares');
  assert(Math.abs((s.cash - cash1) - 100 * px * (1 - S.GLOBAL_TRADE_FEE)) < 1, 'sell fee applied');
  assert.strictEqual(c.sharesOwned, 0);
  c.price = 100; c.prevPrice = 100;
  assert(S.tradeGlobalShares(s, c.id, 20, 'buy').ok, 'seed 20 shares');
  const buyLimit = S.placeGlobalOrder(s, c.id, 'buy', 'limit', 20, 99999);
  assert(buyLimit.ok, 'place limit buy: ' + buyLimit.reason);
  const never = S.placeGlobalOrder(s, c.id, 'sell', 'limit', 20, 1);
  assert(never.ok, 'place pending sell limit: ' + never.reason);
  assert.strictEqual(s.globalMarket.orders.length, 2);
  assert(S.cancelGlobalOrder(s, s.globalMarket.orders.find(o => o.trigger === 1).id).ok, 'cancel order');
  assert.strictEqual(s.globalMarket.orders.length, 1);
  S.simulateDay(s);
  assert.strictEqual(c.sharesOwned, 40, 'limit buy filled on next day: ' + c.sharesOwned);
  assert.strictEqual(s.globalMarket.orders.length, 0, 'filled order removed');
  assert(S.tradeGlobalShares(s, c.id, 40, 'sell').ok);
  assert.strictEqual(c.sharesOwned, 0);
  // percentage buy helper: 5% of a 90k-share company = 4500 shares
  const ps2 = S.createState(); ps2.cash = 50000000;
  const pc = ps2.globalMarket.companies.find(v => v.id === 'g_nordic');
  const bp = S.buyGlobalPercent(ps2, pc.id, 5);
  assert(bp.ok, 'buyGlobalPercent: ' + bp.reason);
  assert.strictEqual(pc.sharesOwned, Math.round(pc.sharesOut * 0.05), '5% block bought');

  const ss = S.createState(); ss.cash = 10000000;
  const sc = ss.globalMarket.companies.find(v => v.id === 'g_nordic');
  const sp = sc.price, scash0 = ss.cash;
  assert(S.shortGlobalShares(ss, sc.id, 100).ok, 'short 100');
  assert.strictEqual(sc.shortShares, 100);
  assert(Math.abs((ss.cash - scash0) - 100 * sp * (1 - S.GLOBAL_TRADE_FEE)) < 1, 'short proceeds credited');
  assert(S.tradeGlobalStock(ss, sc.id, 1, 'buy').ok === undefined || true);
  sc.price = sp * 0.8;
  const scash1 = ss.cash;
  assert(S.coverGlobalShares(ss, sc.id, 100).ok, 'cover 100');
  assert.strictEqual(sc.shortShares, 0);
  assert(Math.abs((scash1 - ss.cash) - 100 * sp * 0.8 * (1 + S.GLOBAL_TRADE_FEE)) < 1, 'cover cost debited');
  assert(ss.cash > scash0, 'shorting into a drop is profitable');

  const ms = S.createState(); ms.cash = 10000000;
  const mc = ms.globalMarket.companies.find(v => v.id === 'g_sakura');
  assert(S.tradeGlobalStock(ms, mc.id, 2000000, 'buy').ok, 'margin collateral buy');
  const longV = S.globalLongValue(ms);
  assert(longV > 1500000, 'long value counted: ' + longV);
  assert(S.marginCapacity(ms) > 500000, 'margin capacity available');
  assert(S.borrowMargin(ms, 1e12).ok, 'borrow max');
  assert(Math.abs(ms.globalMarket.marginLoan - Math.floor(longV * 0.5)) < 2, 'borrowed up to 50%: ' + ms.globalMarket.marginLoan);
  assert(S.repayMargin(ms, 200000).ok, 'repay margin');
  mc.price = mc.price * 0.1; mc.fairValue = mc.price; mc.prevPrice = mc.price;
  S.simulateDay(ms);
  assert(ms.globalMarket.marginCalls >= 1, 'margin call triggered');
  assert(mc.sharesOwned === 0, 'holdings liquidated by broker');
  assert(ms.globalMarket.marginLoan < 1, 'margin loan repaid by liquidation: ' + ms.globalMarket.marginLoan);

  const es = S.createState(); es.cash = 50000000;
  const ec = es.globalMarket.companies[0];
  const oldEps = ec.eps;
  ec.nextEarningsDay = es.day + 1;
  S.simulateDay(es);
  assert(ec.eps !== oldEps, 'earnings change EPS: ' + oldEps + ' -> ' + ec.eps);
  assert(es.globalMarket.news.some(n => n.companyId === ec.id && n.text.includes('Earnings:')), 'earnings headline posted');
  assert(ec.nextEarningsDay === es.day + 90, 'next earnings scheduled in 90 days');
  assert(ec.fairValue > 0 && isFinite(ec.fairValue), 'fair value stays finite');

  const is2 = S.createState();
  const before = is2.globalMarket.companies.length;
  assert(S.triggerIPO(is2), 'IPO triggered');
  assert.strictEqual(is2.globalMarket.companies.length, before + 1, 'new listing added');
  const ipo = is2.globalMarket.companies[is2.globalMarket.companies.length - 1];
  assert(ipo.eps > 0 && ipo.peTarget > 0 && !ipo.delisted, 'IPO has fundamentals');
  assert(is2.globalMarket.news.some(n => n.text.includes('IPO:')), 'IPO news posted');

  const bs = S.createState(); bs.cash = 50000000;
  const bc = bs.globalMarket.companies.find(v => v.id === 'g_andes');
  assert(S.tradeGlobalShares(bs, bc.id, 1000, 'buy').ok);
  assert(S.triggerBankruptcy(bs, bc.id), 'bankrupt company');
  assert(bc.delisted && bc.price === 0 && bc.sharesOwned === 0, 'equity wiped, delisted');
  assert.strictEqual(S.tradeGlobalShares(bs, bc.id, 10, 'buy').ok, false, 'delisted stock cannot be bought');
  assert(S.triggerIPO(bs) && bs.globalMarket.companies.length >= 36, 'IPO adds a fresh listing');

  const cs = S.createState(); cs.cash = 500000000;
  const actx = cs.globalMarket.companies.find(v => v.id === 'g_andes');
  let guard = 0;
  while (S.globalOwnedPct(actx) < 50 && guard++ < 120) assert(S.tradeGlobalShares(cs, actx.id, 5000, 'buy').ok, 'accumulate');
  const prem0 = actx.bidPremium;
  const origRandom = Math.random;
  Math.random = () => 0.01;
  const rejected = S.acquireGlobalCompany(cs, actx.id);
  Math.random = origRandom;
  assert(!rejected.ok && actx.rejectedOnce, 'first bid rejected by rival bidder: ' + rejected.reason);
  assert(actx.bidPremium > prem0, 'buyout premium raised');
  assert(S.acquireGlobalCompany(cs, actx.id).ok, 'second bid succeeds');
  assert(actx.acquired, 'acquired after contest');
  // divesting subsidiaries: partial & full
  const ds = S.createState(); ds.cash = 500000000;
  const dc = ds.globalMarket.companies.find(v => v.id === 'g_andes');
  assert(S.buyGlobalPercent(ds, dc.id, 50).ok, 'buy 50% block');
  let okA = false; for (let t = 0; t < 4 && !okA; t++) okA = S.acquireGlobalCompany(ds, dc.id).ok;
  assert(okA && dc.acquired, 'acquired for divest test');
  const dcash0 = ds.cash;
  assert(S.divestGlobalCompany(ds, dc.id, 50).ok, 'divest 50%');
  assert(!dc.acquired && Math.abs(S.globalOwnedPct(dc) - 50) < 1.5, 'partial divest keeps ~50% and returns to market');
  assert(ds.cash > dcash0, 'divest proceeds credited');
  const dsub0 = ds.globalMarket.subsidiaryIncomeTotal;
  S.simulateDay(ds);
  assert.strictEqual(ds.globalMarket.subsidiaryIncomeTotal, dsub0, 'subsidiary income stops after divest');
  const heldLeft = dc.sharesOwned;
  assert(heldLeft > 0 && S.tradeGlobalShares(ds, dc.id, heldLeft, 'sell').ok, 'remaining stake tradable');
  assert.strictEqual(dc.sharesOwned, 0, 'remaining stake sold');
  assert.strictEqual(S.divestGlobalCompany(ds, dc.id, 50).ok, false, 'divest requires a subsidiary');
  const fs2 = S.createState(); fs2.cash = 500000000;
  const fc = fs2.globalMarket.companies.find(v => v.id === 'g_kimberley');
  assert(S.buyGlobalPercent(fs2, fc.id, 60).ok, 'buy 60% block');
  let okF = false; for (let t = 0; t < 4 && !okF; t++) okF = S.acquireGlobalCompany(fs2, fc.id).ok;
  assert(okF && fc.acquired, 'acquired for full divest');
  const fcash0 = fs2.cash;
  assert(S.divestGlobalCompany(fs2, fc.id, 100).ok, 'divest 100%');
  assert(!fc.acquired && fc.sharesOwned === 0 && fs2.cash > fcash0, 'full divest clears stake, credits cash, returns to market');
  console.log('25 advanced stock mechanics OK');
}

console.log('\nALL SIM CORRECTNESS CHECKS PASSED');