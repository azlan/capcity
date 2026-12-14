import * as S from '../sim/index.js';
import { G } from './app-state.js';
import { $, fmt$, fmtPrice, fmt, fmtCompact, PROD_EMOJI } from './format.js';
import { toast } from './feedback.js';
import { renderAll } from './panels.js';

let sliderHeld = false;
export function isSliderHeld(): boolean { return sliderHeld; }
window.addEventListener('pointerup', () => { sliderHeld = false; });
window.addEventListener('pointercancel', () => { sliderHeld = false; });

export function pips(level, max) {
  let s = '';
  for (let i = 0; i < max; i++) s += i < level ? '●' : '○';
  return s;
}

export function renderSelected() {
  const body = $('selBody');
  const f = G.game.facilities.find(v => v.id === G.selectedFacilityId);
  if (!f) {
    const selTile = G.selectedTile || (G.selectedBuildIdx !== null ? G.hoverTile : null); // live hover preview while placing
    const rfEntry = selTile ? G.game.rivals.flatMap(r => (r.facilities || []).map(fac => ({ r, fac }))).find(e => (e.fac.cityId || 0) === G.currentCity && e.fac.x === selTile.x && e.fac.y === selTile.y) : undefined;
    if (rfEntry && selTile) {
      const rf = rfEntry.fac;
      $('selTitle').textContent = rfEntry.r.emoji + ' ' + rfEntry.r.name + ' · ' + rf.type;
      const rp = rf.productId ? rfEntry.r.products[rf.productId] : null;
      body.innerHTML = '<dl class="kv"><dt>Owner</dt><dd>' + rfEntry.r.emoji + ' ' + rfEntry.r.name + ' (' + rfEntry.r.personality + ' · ' + ((S.INDUSTRIES as any)[rfEntry.r.specialty]?.label || 'General') + ')</dd>' +
        '<dt>Building</dt><dd>' + rf.type + (rf.productId ? ' · ' + S.P[rf.productId].name : '') + '</dd>' +
        '<dt>Built</dt><dd>Day ' + rf.builtDay + '</dd>' +
        (rp ? '<dt>Their price</dt><dd>' + fmtPrice(rp.price) + '/u</dd><dt>Their quality</dt><dd>' + Math.round(rp.quality) + '</dd>' : '') +
        '</dl><p>🦖 Rival-owned plot — they claimed it first. Rivals keep expanding onto free plots every few weeks, so the best centre plots go fast. Buy 50%+ of their shares to take over by force.</p>';
      return;
    }
    const neuEntry = selTile ? (G.game.neutrals || []).find(n => (n.cityId || 0) === G.currentCity && n.x === selTile.x && n.y === selTile.y) : undefined;
    const ownedHere = selTile ? (G.game.ownedLand || []).some(o => (o.cityId || 0) === G.currentCity && o.x === selTile.x && o.y === selTile.y) : false;
    $('selTitle').textContent = selTile ? 'Empty plot · ' + S.CITIES[G.currentCity].name + ' · ' + S.districtAt(selTile.x, selTile.y, G.currentCity) : 'Nothing selected';
    if (selTile) {
      const t = S.trafficAt(selTile.x, selTile.y, G.currentCity);
      const tip = t > 1.2 ? '⭐ Prime retail location! A Store here will sell far more.'
        : t > 0.9 ? 'Decent foot traffic — stores work here.'
        : 'Quiet plot — fine for farms/factories, weak for stores.';
      const placingOpt = G.selectedBuildIdx !== null ? S.ALL_BUILD[G.selectedBuildIdx] : null;
      const isHQTile = G.currentCity === 0 && ((selTile.x === 0 && selTile.y === 0) || (selTile.x === S.MAP_W - 1 && selTile.y === 0) || (selTile.x === 0 && selTile.y === S.MAP_H - 1));
      const landCostHere = ownedHere ? 0 : neuEntry ? S.landBuyoutPrice(selTile.x, selTile.y, G.currentCity) : S.landPrice(selTile.x, selTile.y, G.currentCity);
      const verdict = placingOpt
        ? '<p>' + (isHQTile ? '🚫 Rival HQ plot — cannot build here.' : G.game.cash >= placingOpt.cost + landCostHere ? '✅ Can build <strong>' + placingOpt.type + (placingOpt.product ? ' · ' + S.P[placingOpt.product].name : '') + '</strong> here for ' + fmt$(placingOpt.cost + landCostHere) + ' (' + fmt$(placingOpt.cost) + ' building + ' + (ownedHere ? '$0 owned land' : fmt$(Math.round(landCostHere)) + ' land') + ').' : '⚠️ Cannot afford <strong>' + placingOpt.type + '</strong> here — needs ' + fmt$(placingOpt.cost + landCostHere) + ' incl. land, you have ' + fmt$(G.game.cash) + '.') + '</p>'
        : '';
      body.innerHTML = '<dl class="kv"><dt>District</dt><dd>' + S.CITIES[G.currentCity].name + ' · ' + S.districtAt(selTile.x, selTile.y, G.currentCity) + '</dd>' +
        '<dt>Foot traffic</dt><dd>×' + t.toFixed(2) + '</dd>' +
        '<dt>Land price</dt><dd>' + (ownedHere ? 'Owned (free)' : fmt$(Math.round(neuEntry ? S.landBuyoutPrice(selTile.x, selTile.y, G.currentCity) : S.landPrice(selTile.x, selTile.y, G.currentCity))) + (neuEntry ? ' buyout' : '')) + '</dd></dl><p>' + tip + '</p>' +
        (neuEntry ? '<p>🏠 Occupied by a local ' + neuEntry.kind + ' — building here buys it out.</p>' : '') +
        '<p class="muted">Pick a building card below, then click this plot to build.</p>' + verdict;
    } else {
      $('selTitle').textContent = 'Nothing selected';
      body.innerHTML = '<p class="muted">Click a building on the map to manage it, or pick a card below and click an empty plot to build.</p>' +
        '<p>💡 Busy centre plots sell far more. Farms and factories can go anywhere — stores are where location counts.</p>';
    }
    return;
  }
  const P = S.P;
  const prod: any = f.productId! ? P[f.productId!] : null;
  $('selTitle').textContent = f.type + (prod ? ' · ' + prod.name : '') + ' (' + S.cityOf(f).name + ' · ' + S.districtAt(f.x, f.y, f.cityId || 0) + ')';
  let h = '';
  if (f.offlineDays && f.offlineDays > 0) h += '<div class="chain-box">🛠️ <strong>Offline — under repair!</strong> Back in ' + f.offlineDays + ' day' + (f.offlineDays > 1 ? 's' : '') + '. Nothing produced or sold meanwhile.</div>';
  if (f.depleted) h += '<div class="chain-box">' + ((f.productId! === 'iron' || f.productId! === 'copper' || f.productId! === 'crude') ? '⛏️' : '⚠️') + ' <strong>Depleted!</strong> This ' + f.type + ' has no ' + (prod ? prod.name : 'resources') + ' left. Sell it (button below) or keep buying ' + (prod ? prod.name : 'resources') + ' on the market.</div>';
  if (f.kind === 'store' && f.stockoutDays >= 2) h += '<div class="chain-box">⚠️ <strong>Stock-outs!</strong> Shelves empty ' + f.stockoutDays + ' days running. Build more production upstream or let it buy wholesale.</div>';
  if (f.kind === 'factory' && f.lastProduced === 0 && G.game.day > 3) h += '<div class="chain-box">⚠️ Made <strong>0 today</strong> — it is starved of inputs. Build the farm/mine upstream (or enable market buying).</div>';

  if ((f.cityId || 0) > 0) {
    const c = S.cityOf(f);
    h += '<div class="chain-box">🚢 <strong>' + c.name + ' logistics:</strong> market prices ×' + c.marketFactor.toFixed(2) + ' · inter-city shipping ' + Math.round(c.shipRate * 100) + '% on supplies. ' + c.blurb + '</div>';
  }
  // Supply chain box
  h += '<div class="chain-box">';
  if (f.kind === 'primary') {
    const users = S.PRODUCTS.filter(p => p.recipe && p.recipe.inputs[f.productId!]).map(p => p.name).join(', ') || '—';
    h += '🌾 Produces <strong>' + prod.name + '</strong> (~' + S.capacityOf(G.game, f) + '/day).<br>Used by: ' + users + '.<br>📦 In warehouse: <strong>' + fmt(G.game.pool[f.productId!].qty) + '</strong> units.' +
      (typeof f.reserve === 'number' && isFinite(f.reserve) ? '<br>⛏️ Reserve left: <strong>' + fmt(Math.max(0, f.reserve)) + '</strong> units.' : '') +
      '<br>🌤️ Season now: ×' + S.seasonFactorFor(f.productId!, G.game.day).toFixed(2);
  } else if (f.kind === 'factory') {
    const ins = Object.keys(prod.recipe.inputs).map(inp =>
      (PROD_EMOJI[inp] || '') + ' ' + P[inp].name + ' ×' + prod.recipe.inputs[inp] + ' — warehouse <strong>' + fmt(G.game.pool[inp].qty) + '</strong> (market ' + fmt$(P[inp].wholesale * G.game.supplyFactor) + '/u)'
    ).join('<br>');
    h += '🏭 Recipe:<br>' + ins + '<br>📦 ' + prod.name + ' in warehouse: <strong>' + fmt(G.game.pool[prod.id].qty) + '</strong> · made yesterday: <strong>' + fmt(f.lastProduced) + '</strong> · quality <strong>' + Math.round(f.lastQuality || prod.baseQuality) + '</strong>' +
      (f.lastBoughtMarket > 0 ? '<br>🛒 Bought ' + fmt(f.lastBoughtMarket) + 'u on the market (integration would be cheaper!)' : '');
  } else if (f.kind === 'store') {
    h += '🏪 Stock: <strong>' + fmt(f.stockQty) + '</strong> units · quality <strong>' + Math.round(f.stockQuality) + '</strong> · unit cost ' + fmt$(f.stockCost) + '<br>' +
      '📦 Finished in warehouse: <strong>' + fmt(G.game.pool[prod.id].qty) + '</strong> · wholesale fallback ' + fmt$(prod.wholesale * G.game.supplyFactor) + '/u<br>' +
      '🚶 Foot traffic here: <strong>×' + f.traffic.toFixed(2) + '</strong> · market share ≈ <strong>' + (f.lastShare || 0) + '%</strong>';
  } else if (f.kind === 'media') {
    h += '📺 Media outlet earning ad revenue. Reach ~<strong>' + fmt(S.capacityOf(G.game, f)) + '</strong>, earned yesterday <strong>' + fmt$(f.lastMediaRevenue || 0) + '</strong>.<br>' +
      '✨ Brand halo: each outlet makes your advertising <strong>+18% stronger</strong> and slowly builds awareness of everything you sell.' +
      '<br>Reach by type: Newspaper 12k · Radio 30k · TV 80k.';
  } else if (f.kind === 'realestate') {
    const opt = S.ALL_BUILD.find(o => o.type === f.type) || {} as any;
    const units = Math.round((opt.capacity || 0) * (1 + 0.35 * f.up.capacity));
    h += '🔑 ' + units + ' units · rent collected yesterday <strong>' + fmt$(f.lastRent || 0) + '</strong>.<br>' +
      '🚶 Location traffic here: ×' + S.trafficAt(f.x, f.y, f.cityId || 0).toFixed(2) + ' (centre/waterfront pays best).<br>' +
      '📈 Owned ' + Math.floor((f.ageDays || 0) / 30) + ' months — value appreciates ~0.1%/day.';
  } else {
    h += f.type === 'R&D Lab'
      ? '🔬 Each R&D Lab: <strong>+5 quality</strong> to everything you manufacture, in every city. You have <strong>' + S.supportBonus(G.game, 'R&D Lab') + '</strong>.'
      : '📢 Each Ad Agency: <strong>+6% brand power</strong> for every product, in every city. You have <strong>' + S.supportBonus(G.game, 'Ad Agency') + '</strong>.';
  }
  h += '</div>';

  // Stats
  h += '<dl class="kv">';
  if (f.kind !== 'support') {
    h += '<dt>Made (lifetime)</dt><dd>' + fmt(f.producedTotal) + '</dd>';
    if (f.kind === 'store') h += '<dt>Sold (lifetime)</dt><dd>' + fmt(f.soldTotal) + '</dd><dt>Profit (lifetime)</dt><dd>' + fmt$(f.profitTotal) + '</dd><dt>Sold yesterday</dt><dd>' + fmt(f.lastSold) + '</dd>';
  }
  if (f.kind === 'media') h += '<dt>Media revenue (yesterday)</dt><dd>' + fmt$(f.lastMediaRevenue || 0) + '</dd>';
  if (f.kind === 'realestate') h += '<dt>Rent (yesterday)</dt><dd>' + fmt$(f.lastRent || 0) + '</dd><dt>Value growth</dt><dd>+' + Math.round((f.ageDays || 0) * 0.1) + '%</dd>';
  h += '<dt>Resale value</dt><dd>' + fmt$(S.facilityValue(f) * 0.8) + '</dd></dl>';

  // Price slider (stores)
  if (f.kind === 'store') {
    const ref = prod.refPrice;
    h += '<div class="price-row"><span>🏷️ Price</span>' +
      '<input type="range" id="priceSlider" min="' + (ref * 0.5) + '" max="' + (ref * 1.9) + '" step="' + (ref * 0.02) + '" value="' + f.price + '">' +
      '<span class="pv" id="priceVal">' + fmtPrice(f.price) + '/u (ref ' + fmtPrice(ref) + ')</span></div>' +
      '<p class="muted">Cheaper = more share. Pricier = more margin per sale. Automation COO nudges this for you.</p>';
  }
  // buy-market toggle
  if (f.kind === 'factory' || f.kind === 'store') {
    h += '<label class="checkrow"><input type="checkbox" id="buyMarketChk" ' + (f.buyMarket ? 'checked' : '') + '> 🛒 Buy missing stock on wholesale market (convenient, pricier)</label>';
  }
  // upgrades
  h += '<div class="upgrid">';
  Object.keys(S.UPGRADES).forEach(k => {
    const u = S.UPGRADES[k];
    const cost = S.upgradeCost(f, k);
    const maxed = !isFinite(cost);
    const dis = maxed || G.game.cash < cost;
    h += '<button class="upbtn" data-upgrade="' + k + '" ' + (dis ? 'disabled' : '') + '><span class="un">' + u.name + ' ' +
      '<span class="pips">' + pips(f.up[k], u.max) + '</span></span>' + u.desc + '<br>' +
      '<span class="uc">' + (maxed ? 'MAX' : fmtCompact(cost)) + '</span></button>';
  });
  h += '</div>';
  const anyAffordable = Object.keys(S.UPGRADES).some(k => { const c = S.upgradeCost(f, k); return isFinite(c) && G.game.cash >= c; });
  const allMaxed = Object.keys(S.UPGRADES).every(k => !isFinite(S.upgradeCost(f, k)));
  h += '<button class="upgradeallbtn" id="btnUpgradeAll" ' + (anyAffordable ? '' : 'disabled') + '>⬆️ Upgrade All' + (allMaxed ? ' — MAXED' : ' — as far as cash allows') + '</button>';
  h += '<button class="sellbtn" id="btnSell">Sell for ' + fmt$(S.facilityValue(f) * 0.8) + '</button>';
  body.innerHTML = h;

  const slider = $('priceSlider');
  if (slider) {
    slider.addEventListener('pointerdown', () => { sliderHeld = true; });
    slider.addEventListener('pointerup', () => { sliderHeld = false; });
    slider.addEventListener('input', () => {
      f.price = parseFloat(slider.value);
      $('priceVal').textContent = fmtPrice(f.price) + '/u (ref ' + fmtPrice(prod.refPrice) + ')';
    });
  }
  const chk = $('buyMarketChk');
  if (chk) chk.addEventListener('change', () => { f.buyMarket = chk.checked; toast(f.buyMarket ? '🛒 Market buying ON — gaps filled at wholesale prices.' : '🚫 Market buying OFF — this business runs only on your own supply chain.', f.buyMarket ? 'good' : 'bad'); });
  body.querySelectorAll('[data-upgrade]').forEach(btn => {
    btn.addEventListener('click', () => {
      const r = S.buyUpgrade(G.game, f.id, btn.dataset.upgrade);
      if (r.ok) { toast('⬆️ Upgrade installed at ' + f.type + ' · ' + (prod ? prod.name : '') + '.', 'good'); }
      else toast('⚠️ ' + r.reason, 'bad');
      renderAll();
    });
  });
  const upAll = $('btnUpgradeAll');
  if (upAll) upAll.addEventListener('click', () => {
    const r = S.buyUpgradeAll(G.game, f.id);
    toast(r.ok ? (r.message || 'Upgraded!') : '⚠️ ' + (r.reason || 'Nothing to upgrade'), r.ok ? 'good' : 'bad');
    renderAll();
  });
  const sell = $('btnSell');
  if (sell) sell.addEventListener('click', () => {
    if (!confirm('Sell this ' + f.type + (prod ? ' · ' + prod.name : '') + ' for ' + fmt$(S.facilityValue(f) * 0.8) + '?')) return;
    S.sellFacility(G.game, f.id);
    G.selectedFacilityId = null;
    toast('💰 Sold. Cash in hand.', 'good');
    renderAll();
  });
}
