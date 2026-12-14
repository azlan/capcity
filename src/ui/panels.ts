import * as S from '../sim/index.js';
import { G } from './app-state.js';
import { $, fmt$, fmtPrice, fmtStock, fmt, fmtCompact, PROD_EMOJI } from './format.js';
import { toast } from './feedback.js';
import { facilityAt, isRivalTile, rivalFacilityAt, canvas, cancelPlacing, goToFacility } from './map.js';
import { renderSelected } from './panel-selected.js';

export function renderHeader() {
  $('stCash').textContent = fmt$(G.game.cash) + (G.game.debt > 0 ? ' (−' + fmt$(G.game.debt) + ' debt)' : '');
  $('stCash').style.color = G.game.cash < 0 ? '#ff8a8a' : '';
  $('stNW').textContent = fmt$(S.netWorth(G.game));
  const p = G.game.stats.lastDayProfit;
  $('stProfit').textContent = G.game.day <= 1 ? '—' : (p >= 0 ? '+' : '') + fmt$(p);
  $('stProfit').style.color = p > 0 ? '#7ee2a8' : (p < 0 ? '#ff8a8a' : '');
  $('stSales').textContent = G.game.day <= 1 ? '—' : fmt$(G.game.stats.lastDaySales);
  $('stDate').textContent = S.monthName(G.game.day) + ' · Day ' + G.game.day;
  $('macroLabel').textContent = G.game.macroLabel + ' (×' + G.game.macro.toFixed(2) + ')';
  const tb = $('trendBadges');
  tb.innerHTML = fountainBadge();
  function fountainBadge() {
    let h = '';
    Object.keys(G.game.trends).forEach(k => { h += '<span class="trend-badge">📈 ' + S.P[k].name + ' +' + Math.round((G.game.trends[k].factor - 1) * 100) + '% (' + G.game.trends[k].daysLeft + 'd)</span> '; });
    Object.entries(G.game.supplyByProduct || {}).forEach(([pid, fct]) => { h += '<span class="trend-badge">🚚 ' + (S.P[pid] ? S.P[pid].name : pid) + ' ×' + fct.toFixed(2) + '</span> '; });
    if (G.game.supplyFactor > 1.08) h += '<span class="trend-badge">🚚 Wholesale ×' + G.game.supplyFactor.toFixed(2) + '</span>';
    return h;
  }
  let status = '';
  if (G.game.debt > 0) status += '🏦 Debt <strong>' + fmt$(G.game.debt) + '</strong> · interest ' + fmt$(G.game.debt * 0.09 / 365) + '/day ';
  if (G.game.insuranceDaysLeft > 0) status += '· 🛡️ Insurance ' + G.game.insuranceDaysLeft + 'd ';
  if (G.game.wageBoostDays > 0) status += '· 💼 Wage deal ' + G.game.wageBoostDays + 'd ';
  if (G.game.strikeDaysLeft > 0) status += '· ✊ Strike ' + G.game.strikeDaysLeft + 'd ';
  $('debtLabel').innerHTML = status;
  $('btnRepay').disabled = G.game.debt <= 0 || G.game.cash <= 0;
  $('btnLoan').disabled = G.game.debt >= 7500000;
}

export function renderQuests() {
  const qs = S.questList(G.game);
  const next = qs.find(q => !q.done);
  $('nextQuest').textContent = next ? next.text : '🏆 All goals complete — sandbox mode. Chase a bigger fortune!';
  $('questList').innerHTML = qs.map(q =>
    '<div class="' + (q.done ? 'done' : '') + (q.final ? ' final' : '') + '">' + (q.done ? '✅' : '⬜') + ' ' + q.text + '</div>'
  ).join('');
}

export function renderBuildingsList() {
  const list = $('buildingsList');
  const countEl = $('buildingsCount');
  if (!list) return;
  const facs = [...G.game.facilities].sort((a, b) => ((a.cityId || 0) - (b.cityId || 0)) || a.type.localeCompare(b.type) || String(a.productId || '').localeCompare(String(b.productId || '')));
  if (countEl) countEl.textContent = facs.length ? '(' + facs.length + ')' : '';
  if (!facs.length) { list.innerHTML = '<p class="muted">No buildings yet — pick a card in Build below.</p>'; return; }
  let h = '', lastCity = -1;
  const upgradeTotal = Object.values(S.UPGRADES).reduce((a: number, u: any) => a + u.max, 0);
  facs.forEach(f => {
    const cid = f.cityId || 0;
    if (cid !== lastCity) {
      lastCity = cid;
      const n = facs.filter(v => (v.cityId || 0) === cid).length;
      h += '<div class="bgroup">' + S.CITIES[cid].emoji + ' ' + S.CITIES[cid].name + ' (' + n + ')</div>';
    }
    const prod = f.productId ? S.P[f.productId] : null;
    const emoji = (S.ALL_BUILD.find(o => o.type === f.type && o.product === f.productId) || {}).emoji || '🏢';
    const sel = f.id === G.selectedFacilityId ? ' sel' : '';
    h += '<div class="brow' + sel + '"><span class="bname">' + emoji + ' ' + f.type + (prod ? ' · ' + prod.name : '') + '</span>' +
      '<span class="bmeta" title="Upgrade points invested / total possible">' + S.districtAt(f.x, f.y, cid) + ' · ⬆ ' + Object.keys(S.UPGRADES).reduce((a: number, k: string) => a + (f.up[k] || 0), 0) + '/' + upgradeTotal + '</span>' +
      '<button class="mini-btn" data-goto="' + f.id + '">🎯 Go</button></div>';
  });
  list.innerHTML = h;
}

export function renderBuild() {
  const grid = $('buildGrid');
  let html = '';
  S.ALL_BUILD.forEach((o, i) => {
    if (G.buildFilter !== 'all' && o.kind !== G.buildFilter) return;
    const afford = G.game.cash >= o.cost;
    html += '<button class="build-card' + (i === G.selectedBuildIdx ? ' selected' : '') + '" data-build="' + i + '">' +
      '<span class="bc-cost">' + fmtCompact(o.cost) + '</span>' +
      '<span class="bc-name">' + (o.emoji || '') + ' ' + o.type + (o.product ? ' · ' + S.P[o.product].name : '') + '</span>' +
      '<div class="bc-blurb">' + o.blurb + '</div>' +
      (o.kind === 'media' ? '<div class="bc-cap">📡 Reach ~' + fmt(o.capacity) + ' · earns ~' + fmt$(o.revenueBase!) + '/day</div>' :
       o.kind === 'realestate' ? '<div class="bc-cap">🔑 ' + o.capacity + ' units · rent ' + fmtPrice(o.rentPerDay!) + '/unit/day</div>' :
       o.capacity ? '<div class="bc-cap">⚙️ ~' + o.capacity + '/day · upkeep ' + fmt$(o.upkeep) + '/day</div>' : '<div class="bc-cap">✨ Global bonus · upkeep ' + fmt$(o.upkeep) + '/day</div>') +
      (!afford ? '<div class="bc-cap" style="color:#d64545">Not enough cash yet</div>' : '') +
      '</button>';
  });
  grid.innerHTML = html || '<p class="muted">Nothing here.</p>';
}

export function renderMarket() {
  const rows = S.PRODUCTS.filter(p => p.tier === 'finished').map(p => {
    const st = G.game.productStats[p.id] || { share: 0 };
    const stores = G.game.facilities.filter(f => f.kind === 'store' && f.productId === p.id);
    const rivalMin = Math.min.apply(null, G.game.rivals.map(r => r.products[p.id].price));
    const trend = G.game.trends[p.id] ? ' 📈' : '';
    return '<div class="mkt-row"><span class="nm">' + (PROD_EMOJI[p.id] || '') + ' ' + p.name + trend + '</span>' +
      '<span><span class="mkt-share" style="display:block"><div style="width:' + Math.min(100, st.share) + '%"></div></span></span>' +
      '<span class="mkt-num">' + st.share + '% · ' + stores.length + '🏪</span></div>' +
      '<div class="muted" style="margin:-2px 0 4px">your stock ' + fmt(G.game.pool[p.id].qty + stores.reduce((a, f) => a + f.stockQty, 0)) + 'u · rival from ' + fmtPrice(rivalMin) + ' · ref ' + fmtPrice(p.refPrice) +
      (() => { const lvl = (G.game.tech || {})[p.id] || 0; const act = (G.game.research || {})[p.id]; if (lvl >= 3) return ' · 🔬 Lv3 MAX'; if (act) return ' <button class="mini-btn" disabled>🔬 Lv' + act.targetLevel + ' · ' + Math.ceil(act.daysLeft) + 'd left</button>'; return ' <button class="mini-btn" data-research="' + p.id + '">🔬 Research Lv' + (lvl + 1) + ' · ' + fmt$(S.researchCost(G.game, p.id)) + ' · ' + (30 * (lvl + 1)) + 'd</button>'; })() + '</div>';
  }).join('');
  $('marketTable').innerHTML = rows;
}

export function renderRivals() {
  // Show each rival's price/quality on your best-selling product (or Bread).
  const mine = S.PRODUCTS.filter(p => p.tier === 'finished').slice()
    .sort((a, b) => ((G.game.productStats[b.id] || {}).sold || 0) - ((G.game.productStats[a.id] || {}).sold || 0));
  const focus = mine[0];
  const fp = S.P[focus.id];
  const ranks = S.companyRankings(G.game);
  const myRank = ranks.findIndex(x => x.isPlayer) + 1;
  const board = '<div class="richlist"><div class="richttl">🏆 Richest companies · you are #' + myRank + ' of ' + ranks.length + '</div>' +
    ranks.map((x, i) => '<div class="richrow' + (x.isPlayer ? ' me' : '') + '"><span class="rk">' + (i + 1) + '</span><span class="rnm">' + x.emoji + ' ' + x.name + '</span><span class="rw">' + fmtCompact(x.worth) + '</span></div>').join('') + '</div>';
  $('rivalsList').innerHTML = board + G.game.rivals.map(r => {
    const rp = r.products[focus.id];
    const mine2 = G.game.facilities.filter(f => f.kind === 'store' && f.productId === focus.id);
    const myPrice = mine2.length ? mine2[0].price : fp.refPrice;
    return '<div class="rival"><span class="rn">' + r.emoji + ' ' + r.name + '</span> <span class="rp">· ' + r.personality + '</span>' +
      '<br>🎯 Specialty: ' + ((S.INDUSTRIES as any)[r.specialty]?.emoji || '🎲') + ' ' + ((S.INDUSTRIES as any)[r.specialty]?.label || 'General') + '<br>On ' + fp.name + ': sells at <strong>' + fmtPrice(rp.price) + '</strong> (quality ' + Math.round(rp.quality) + ') — ' +
      (rp.price < myPrice ? '<span style="color:var(--red);font-weight:700">cheaper than you!</span>' : '<span style="color:var(--green);font-weight:700">you are cheaper ✓</span>') +
      '<br>💰 Market cap <strong>' + fmt$(r.price * r.sharesOut) + '</strong> · <span class="rp">Brand strength ' + Math.round(rp.brand) + '/100</span></div>';
  }).join('') + '<p class="muted">Rivals adapt weekly: price-cutters undercut, innovators raise quality, monopolists muscle brand. Beat them with quality + brand, not just price.</p>';
}

export function renderCityTabs() {
  $('cityTabs').innerHTML = S.CITIES.map((c, i) => {
    const unlocked = i < (G.game.citiesUnlocked || 1);
    const count = G.game.facilities.filter(f => (f.cityId || 0) === i).length;
    const rcount = G.game.rivals.reduce((a, r) => a + (r.facilities || []).filter(f => (f.cityId || 0) === i).length, 0);
    if (unlocked) return '<button class="citytab' + (i === G.currentCity ? ' active' : '') + '" data-city="' + i + '" title="' + c.blurb + '">' + c.emoji + ' ' + c.name + ' · ' + count + '🏢' + (rcount ? ' · ' + rcount + '🦖' : '') + '</button>';
    return '<button class="citytab locked" data-city="' + i + '" data-locked="1" title="' + c.blurb + '">🔒 ' + c.emoji + ' ' + c.name + ' · ' + fmt$(c.unlockCost) + '</button>';
  }).join('');
}

function changeTag(price, prev) {
  if (!prev) return '';
  const d = (price - prev) / prev * 100;
  if (Math.abs(d) < 0.05) return '';
  return ' <span class="' + (d >= 0 ? 'up' : 'down') + '">' + (d >= 0 ? '▲' : '▼') + Math.abs(d).toFixed(1) + '%</span>';
}
export function renderStocks() {
  S.ensurePhase2State(G.game);
  const ps = G.game.playerStock;
  const myPct = ps.sharesOut ? ps.ownedShares / ps.sharesOut * 100 : 100;
  let h = '<div class="rival"><span class="rn">🏢 You · CapCity Corp</span>' + changeTag(ps.price, ps.prevPrice) +
    '<br>Share <strong>' + fmtStock(ps.price) + '</strong> · market cap ' + fmt$(ps.price * ps.sharesOut) +
    '<br>You own <strong>' + myPct.toFixed(1) + '%</strong> of your company' +
    '<div class="stock-btns">' +
    '<button class="mini-btn" data-stock="player" data-act="buy" data-amt="250000">↩️ Buyback $250k</button>' +
    '<button class="mini-btn" data-stock="player" data-act="issue" data-amt="1000000">🆕 Issue $1M shares</button>' +
    '<button class="mini-btn dangerous" data-stock="player" data-act="sell" data-amt="250000">Sell $250k of mine</button>' +
    '</div></div>';
  G.game.rivals.forEach(r => {
    if (r.takenOver) {
      h += '<div class="rival taken"><span class="rn">' + r.emoji + ' ' + r.name + '</span><br>✅ Taken over by you. Gone from the market.</div>';
      return;
    }
    const pct = S.rivalOwnedPct(r);
    const takeover = pct >= 50;
    h += '<div class="rival"><span class="rn">' + r.emoji + ' ' + r.name + '</span>' + changeTag(r.price, r.prevPrice) +
      '<br>Share <strong>' + fmtStock(r.price) + '</strong> · market cap <strong>' + fmt$(r.price * r.sharesOut) + '</strong> · you own <strong>' + pct.toFixed(1) + '%</strong>' +
      (r.sharesOwned ? ' (' + fmt$(r.sharesOwned * r.price) + ')' : '') +
      (takeover ? '<br><span class="up">🚨 50%+ — takeover unlocked! Premium: ' + fmt$(S.takeoverCost(G.game, r.id)) + '</span>' : '') +
      '<div class="stock-btns">' +
      '<button class="mini-btn" data-stock="' + r.id + '" data-act="buy" data-amt="250000">Buy $250k</button>' +
      '<button class="mini-btn" data-stock="' + r.id + '" data-act="buy" data-amt="1000000">Buy $1M</button>' +
      '<button class="mini-btn" data-stock="' + r.id + '" data-act="sell" data-amt="' + Math.round(r.sharesOwned * r.price) + '"' + (r.sharesOwned ? '' : ' disabled') + '>Sell all</button>' +
      '<button class="mini-btn takeover" data-stock="' + r.id + '" data-act="takeover" data-amt="0"' + (takeover ? '' : ' disabled') + '>🚨 Take over</button>' +
      '</div></div>';
  });
  $('stocksList').innerHTML = h;
}

export function renderEventModal() {
  const modal = $('eventModal');
  if (!modal) return;
  const ev = G.game.pendingEvent;
  if (!ev) { modal.classList.add('hidden'); (modal as any).dataset.evKey = ''; return; }
  const key = ev.id + ':' + ev.expiresDay;
  if ((modal as any).dataset.evKey !== key) {
    (modal as any).dataset.evKey = key;
    $('evTitle').textContent = ev.title;
    $('evText').textContent = ev.text + ' (auto-decides in ' + Math.max(0, ev.expiresDay - G.game.day) + ' days)';
    const box = $('evOptions');
    box.innerHTML = '';
    ev.options.forEach((o: any) => {
      const btn = document.createElement('button');
      btn.className = 'btn evopt';
      btn.innerHTML = '<strong>' + o.label + '</strong>' + (o.desc ? '<span class="evdesc">' + o.desc + '</span>' : '');
      btn.addEventListener('click', () => {
        const res = S.resolveEvent(G.game, o.id);
        if (res && res.ok) { toast('✅ ' + o.label, 'good'); renderAll(); }
        else toast('⚠️ ' + ((res && res.reason) || 'Cannot do that'), 'bad');
      });
      box.appendChild(btn);
    });
  } else {
    const p = $('evText');
    if (p) { const base = ev.text; p.textContent = base + ' (auto-decides in ' + Math.max(0, ev.expiresDay - G.game.day) + ' days)'; }
  }
  modal.classList.remove('hidden');
}

let gSectorSig = '';
let stkPctVal = 5;
export function renderGlobalPage() {
  const gm = G.game.globalMarket;
  const idxEl = $('gpIndex');
  if (!gm || !idxEl) return;
  idxEl.textContent = Math.round(gm.index).toLocaleString();
  const id = gm.prevIndex ? (gm.index - gm.prevIndex) / gm.prevIndex * 100 : 0;
  $('gpIndexChg').innerHTML = Math.abs(id) < 0.005 ? '' : '<span class="gc-chg ' + (id >= 0 ? 'up' : 'down') + '">' + (id >= 0 ? '▲ +' : '▼ ') + id.toFixed(2) + '%</span>';
  let port = 0, basis = 0;
  gm.companies.forEach(c => {
    if (c.delisted) return;
    if (c.acquired) { port += c.sharesOut * c.price; basis += c.costBasis; }
    else if (c.sharesOwned) { port += c.sharesOwned * c.price; basis += c.costBasis; }
  });
  $('gpValue').textContent = fmt$(port);
  const pnl = port - basis;
  const pnlEl = $('gpPnl');
  pnlEl.textContent = (pnl >= 0 ? '+' : '') + fmt$(pnl);
  pnlEl.style.color = pnl > 0 ? '#7ee2a8' : (pnl < 0 ? '#ff9b9b' : '');
  $('gpDiv').textContent = fmt$(gm.totalDividends || 0);
  $('gpSub').textContent = fmt$(gm.subsidiaryIncomeTotal || 0);
  // margin bar
  const mEl = $('gpMargin'); if (mEl) mEl.textContent = fmt$(Math.round(gm.marginLoan || 0));
  const capEl = $('gpMarginCap'); if (capEl) capEl.textContent = fmt$(S.marginCapacity(G.game));
  const warnEl = $('gpMarginWarn');
  if (warnEl) {
    const longVal = S.globalLongValue(G.game);
    warnEl.innerHTML = (gm.marginLoan || 0) > 0 ? (gm.marginLoan > longVal * 0.5 ? '<span class="down">⚠️ Near margin call!</span>' : '<span class="muted">· 8%/yr</span>') : '';
  }
  // toolbar controls: sync values / sector options
  const sectorSel = $('gSector');
  if (sectorSel) {
    const sig = [...new Set(gm.companies.map(c => c.sector))].sort().join('|');
    if (gSectorSig !== sig) {
      gSectorSig = sig;
      const sectors = [...new Set(gm.companies.map(c => c.sector))].sort();
      sectorSel.innerHTML = '<option value="All">All sectors</option>' + sectors.map(s => '<option value="' + s + '">' + s + '</option>').join('');
    }
    if (!Array.from(sectorSel.options).some((o: any) => o.value === G.globalSector)) G.globalSector = 'All';
    if (sectorSel.value !== G.globalSector) sectorSel.value = G.globalSector;
  }
  const searchEl = $('gSearch'); if (searchEl && searchEl.value !== G.globalQuery) searchEl.value = G.globalQuery;
  const sortEl = $('gSort'); if (sortEl && sortEl.value !== G.globalSort) sortEl.value = G.globalSort;
  const newsBox = $('globalNews');
  if (newsBox) {
    const items = (gm.news || []).slice(0, 12);
    newsBox.innerHTML = '<h3>📰 Market News &amp; Rumors</h3>' + (items.length ? items.map(n => {
      const tick = n.companyId ? ((gm.companies.find(c => c.id === n.companyId) || {}).ticker || '') : '';
      return '<div class="gn-item ' + n.kind + '"><span class="gn-day">Day ' + n.day + '</span>' + (tick ? '<span class="gc-tick">' + tick + '</span>' : '') + '<span class="gn-text">' + n.text + '</span></div>';
    }).join('') : '<div class="gn-empty">Quiet day on the exchange — company headlines and rumors will appear here as they break.</div>');
  }
  const grid = $('globalGrid');
  if (!grid) return;
  const q = (G.globalQuery || '').trim().toLowerCase();
  const dayPctOf = (c: any) => c.prevPrice ? (c.price - c.prevPrice) / c.prevPrice * 100 : 0;
  const peOf = (c: any) => c.eps > 0 ? c.price / c.eps : 9999;
  const list = gm.companies.filter(c => {
    if (G.globalSector !== 'All' && c.sector !== G.globalSector) return false;
    if (q && !(c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q) || c.sector.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))) return false;
    return true;
  });
  switch (G.globalSort) {
    case 'chg-desc': list.sort((a, b) => dayPctOf(b) - dayPctOf(a)); break;
    case 'chg-asc': list.sort((a, b) => dayPctOf(a) - dayPctOf(b)); break;
    case 'cap-desc': list.sort((a, b) => (b.sharesOut * b.price) - (a.sharesOut * a.price)); break;
    case 'pe-asc': list.sort((a, b) => peOf(a) - peOf(b)); break;
    case 'yield-desc': list.sort((a, b) => b.dividendYield - a.dividendYield); break;
    case 'name': list.sort((a, b) => a.name.localeCompare(b.name)); break;
  }
  const gridBusy = !!(document.activeElement && (document.activeElement as any).matches && (document.activeElement as any).matches('#globalGrid input[type="range"]'));
  if (!gridBusy) grid.innerHTML = list.map(c => {
    if (c.delisted) {
      return '<div class="gcard delisted"><div class="gc-top"><span class="gc-emoji">💀</span><span class="gc-name"><b>' + c.name + '</b><span>' + c.sector + ' · ' + c.country + '</span></span><span class="gc-tick">' + c.ticker + '</span></div><div class="gc-meta"><b>Bankrupt — delisted. Shares are worthless.</b></div></div>';
    }
    const recent = (gm.news || []).find(n => n.companyId === c.id && G.game.day - n.day <= 10);
    const newsLine = recent ? '<div class="gc-newsline ' + recent.kind + '">' + recent.text + '</div>' : '';
    const hist = (c.history && c.history.length ? c.history : [c.price]).slice(-24);
    const min = Math.min.apply(null, hist), max = Math.max.apply(null, hist);
    const span = (max - min) || 1;
    const pts = hist.map((v, i) => ((i / Math.max(1, hist.length - 1)) * 118).toFixed(1) + ',' + (31 - ((v - min) / span) * 26).toFixed(1)).join(' ');
    const rising = hist[hist.length - 1] >= hist[0];
    const sparkCol = rising ? '#1e9e62' : '#d64545';
    const pct = S.globalOwnedPct(c);
    const dayPct = dayPctOf(c);
    const pctTag = '<span class="gc-chg ' + (dayPct >= 0 ? 'up' : 'down') + '">' + (dayPct >= 0 ? '▲ +' : '▼ ') + dayPct.toFixed(2) + '%</span>';
    const val = c.acquired ? c.sharesOut * c.price : c.sharesOwned * c.price;
    const pnl2 = val - c.costBasis;
    const owned = c.sharesOwned ? '<div class="gc-meta"><span>You own <b>' + pct.toFixed(1) + '%</b> (' + c.sharesOwned.toLocaleString() + ' sh · ' + fmtCompact(val) + ')</span><span>P&amp;L <b style="color:' + (pnl2 >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (pnl2 >= 0 ? '+' : '') + fmtCompact(pnl2) + '</b></span></div>' : '';
    const shortLine = c.shortShares ? '<div class="gc-meta"><span>🐻 Short <b>' + c.shortShares.toLocaleString() + ' sh</b> · liability ' + fmtCompact(c.shortShares * c.price) + '</span></div>' : '';
    const pe = c.eps > 0 ? (c.price / c.eps).toFixed(1) : '—';
    let actions = '';
    if (c.acquired) {
      actions = '<div class="gc-owned">✅ Wholly-owned subsidiary · earning +' + fmt$(c.baseProfit) + '/day</div>' +
        '<div class="gc-btns">' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="details">📈 Details</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="divest" data-pct="25">💸 Sell 25%</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="divest" data-pct="50">Sell 50%</button>' +
        '<button class="mini-btn dangerous" data-gstock="' + c.id + '" data-gact="divest" data-pct="100">Sell all</button>' +
        '</div>';
    } else {
      const canAcq = pct >= 50;
      const acqCost = S.globalAcquireCost(G.game, c.id);
      actions = '<div class="gc-btns">' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="details">📈 Details</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="buy" data-amt="250000">Buy $250K</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="buy" data-amt="1000000">Buy $1M</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="sell" data-amt="250000"' + (c.sharesOwned ? '' : ' disabled') + '>Sell $250K</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="sell" data-amt="' + Math.max(1, Math.round(c.sharesOwned * c.price)) + '"' + (c.sharesOwned ? '' : ' disabled') + '>Sell all</button>' +
        '<button class="mini-btn acquire" data-gstock="' + c.id + '" data-gact="acquire" data-amt="0"' + (canAcq ? '' : ' disabled') + ' title="' + (canAcq ? 'Buy out remaining shareholders (rivals may bid against you)' : 'Own 50%+ to acquire') + '">🚩 ' + (canAcq ? 'Acquire ' + fmtCompact(isFinite(acqCost) ? acqCost : 0) : 'Acquire (need 50%)') + '</button>' +
        '</div>';
      const pctPick = (G.globalBuyPct && G.globalBuyPct[c.id]) || 5;
      const pctSh = Math.min(Math.round(c.sharesOut * pctPick / 100), Math.max(0, c.sharesOut - c.sharesOwned));
      const pctCost = pctSh * c.price * (1 + S.GLOBAL_TRADE_FEE);
      actions += '<div class="gc-pct" title="Slide to choose what percentage of the whole company to buy in one order">' +
        '<span class="gc-pct-t">Buy %</span>' +
        '<input type="range" min="0.5" max="100" step="0.5" value="' + pctPick + '" data-pct-slider="' + c.id + '" aria-label="Percent of company to buy">' +
        '<span class="gc-pct-v" data-pct-label="' + c.id + '">' + pctPick + '% · ' + fmtCompact(pctSh) + ' sh · ' + fmtCompact(pctCost) + '</span>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="buypct">Buy ' + pctPick + '%</button></div>';
    }
    return '<div class="gcard' + (c.acquired ? ' acq' : '') + '">' +
      '<div class="gc-top"><span class="gc-emoji">' + c.emoji + '</span><span class="gc-name"><b>' + c.name + '</b><span>' + c.sector + ' · ' + c.country + '</span></span><span class="gc-tick">' + c.ticker + '</span></div>' +
      '<div class="gc-mid"><span class="gc-price"><strong>' + fmtStock(c.price) + '</strong>' + pctTag + '</span>' +
      '<svg class="gc-spark" viewBox="0 0 118 34" preserveAspectRatio="none"><polyline fill="none" stroke="' + sparkCol + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/></svg></div>' +
      '<div class="gc-meta"><span>Div yield <b>' + (c.dividendYield * 100).toFixed(1) + '%</b></span><span>P/E <b>' + pe + '</b></span><span>EPS <b>$' + (c.eps || 0).toFixed(2) + '</b></span><span>Mkt cap <b>' + fmtCompact(c.sharesOut * c.price) + '</b></span></div>' +
      '<div class="gc-own' + (c.acquired ? ' full' : '') + '"><div style="width:' + Math.min(100, pct) + '%"></div></div>' + owned + shortLine + newsLine + actions +
      '</div>';
  }).join('') || '<div class="gn-empty">No companies match your filter.</div>';
  renderStockModal();
}

function drawStockChart(c: any): void {
  const cvs = $('stockChart');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  const W = cvs.width, H = cvs.height;
  ctx.clearRect(0, 0, W, H);
  const hist = (c.history && c.history.length ? c.history : [c.price || 0]).slice(-120);
  const padL = 54, padR = 12, padT = 14, padB = 22;
  const min0 = Math.min.apply(null, hist), max0 = Math.max.apply(null, hist);
  const lo = min0 * 0.985, hi = Math.max(max0 * 1.015, lo + 0.01);
  const x = (i: number) => padL + (i / Math.max(1, hist.length - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  ctx.font = '10px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = '#8b97a8'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let g = 0; g <= 4; g++) {
    const v = lo + (hi - lo) * (g / 4);
    const yy = y(v);
    ctx.strokeStyle = g === 0 ? '#d9e1ee' : '#e6edf6'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(W - padR, yy); ctx.stroke();
    ctx.fillText('$' + v.toFixed(v >= 100 ? 0 : 2), padL - 6, yy);
  }
  const rising = hist[hist.length - 1] >= hist[0];
  const lineCol = rising ? '#169c5b' : '#d94b4b';
  ctx.beginPath();
  hist.forEach((v: number, i: number) => { if (i === 0) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v)); });
  ctx.lineTo(x(hist.length - 1), H - padB); ctx.lineTo(x(0), H - padB); ctx.closePath();
  const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
  grad.addColorStop(0, rising ? 'rgba(22,156,91,.22)' : 'rgba(217,75,75,.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath();
  hist.forEach((v: number, i: number) => { if (i === 0) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v)); });
  ctx.strokeStyle = lineCol; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  const lx = x(hist.length - 1), ly = y(hist[hist.length - 1]);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(lx, ly, 4, 0, 7); ctx.fill();
  ctx.fillStyle = lineCol; ctx.beginPath(); ctx.arc(lx, ly, 2.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#8b97a8'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(hist.length + ' trading days', padL, H - 4);
  ctx.textAlign = 'right';
  ctx.fillText('latest $' + (c.price || 0).toFixed(2), W - padR, H - 4);
}

export function renderStockModal() {
  const modal = $('stockModal');
  if (!modal) return;
  const id = G.openStockId;
  if (!id) { modal.classList.add('hidden'); return; }
  const gm = G.game.globalMarket;
  const c = gm && gm.companies.find(v => v.id === id);
  if (!c) { G.openStockId = null; modal.classList.add('hidden'); return; }
  $('stkName').textContent = c.emoji + ' ' + c.name + ' (' + c.ticker + ')';
  $('stkSub').textContent = c.sector + ' · ' + c.country + (c.acquired ? ' · subsidiary' : c.delisted ? ' · delisted' : '');
  $('stkPrice').textContent = c.delisted ? '$0.00' : fmtStock(c.price);
  const dayPct = c.prevPrice ? (c.price - c.prevPrice) / c.prevPrice * 100 : 0;
  $('stkChg').innerHTML = c.delisted ? '' : '<span class="gc-chg ' + (dayPct >= 0 ? 'up' : 'down') + '">' + (dayPct >= 0 ? '▲ +' : '▼ ') + dayPct.toFixed(2) + '%</span>';
  const pe = c.eps > 0 ? (c.price / c.eps).toFixed(1) : '—';
  const hist = c.history || [c.price];
  const lo = Math.min.apply(null, hist), hi = Math.max.apply(null, hist);
  $('stkFunds').innerHTML = '<span>Mkt cap <b>' + fmtCompact(c.sharesOut * c.price) + '</b></span><span>P/E <b>' + pe + '</b></span><span>EPS <b>$' + (c.eps || 0).toFixed(2) + '</b></span><span>Div yield <b>' + ((c.dividendYield || 0) * 100).toFixed(1) + '%</b></span><span>History range <b>$' + (c.delisted ? '0' : lo.toFixed(2)) + '–$' + hi.toFixed(2) + '</b></span>';
  let posHtml = '';
  if (c.acquired) posHtml = '✅ Wholly-owned subsidiary — pays +' + fmt$(c.baseProfit) + '/day.';
  else if (c.delisted) posHtml = '💀 Bankrupt — delisted, shares worthless.';
  else {
    if (c.sharesOwned) {
      const val = c.sharesOwned * c.price, pnl = val - c.costBasis;
      posHtml += 'Long: <b>' + c.sharesOwned.toLocaleString() + ' shares</b> (' + S.globalOwnedPct(c).toFixed(1) + '%) · value ' + fmt$(val) + ' · P&L <b style="color:' + (pnl >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (pnl >= 0 ? '+' : '') + fmt$(pnl) + '</b><br>';
    }
    if (c.shortShares) {
      const liab = c.shortShares * c.price, pnl = c.shortProceeds - liab;
      posHtml += '🐻 Short: <b>' + c.shortShares.toLocaleString() + ' shares</b> · liability ' + fmt$(liab) + ' · P&L <b style="color:' + (pnl >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (pnl >= 0 ? '+' : '') + fmt$(pnl) + '</b><br>';
    }
    if (!c.sharesOwned && !c.shortShares) posHtml = 'No position yet — buy shares and reach 50%+ to unlock acquisition.';
  }
  $('stkPos').innerHTML = '<div>' + posHtml + '</div>';
  const recNews = (gm.news || []).filter(n => n.companyId === c.id).slice(0, 6);
  $('stkNews').innerHTML = recNews.length ? recNews.map(n => '<div class="gn-item ' + n.kind + '"><span class="gn-day">Day ' + n.day + '</span><span class="gn-text">' + n.text + '</span></div>').join('') : '<div class="st-empty">No recent headlines for this company.</div>';
  const orders = (gm.orders || []).filter(o => o.companyId === c.id);
  $('stkOrders').innerHTML = orders.length ? orders.map(o => '<div class="st-order"><span>' + (o.type === 'limit' ? 'Limit' : 'Stop') + ' ' + o.side + ' ' + o.shares.toLocaleString() + ' @ $' + o.trigger.toFixed(2) + '</span><button class="mini-btn" data-cancelorder="' + o.id + '">✕</button></div>').join('') : '<div class="st-empty">No open orders.</div>';
  const own = $('stkOwnPanel');
  if (own) {
    if (c.acquired) own.innerHTML = '<h4>Subsidiary</h4><div class="st-empty">Wholly-owned — pays +' + fmt$(c.baseProfit) + '/day. Sell part or all on the exchange below; daily income stops when you divest.</div>' +
      '<div class="st-row" style="margin-top:6px">' +
      '<button class="mini-btn" data-stk-divest="25">💸 Sell 25%</button>' +
      '<button class="mini-btn" data-stk-divest="50">Sell 50%</button>' +
      '<button class="mini-btn dangerous" data-stk-divest="100">Sell all</button>' +
      '</div>';
    else if (c.delisted) own.innerHTML = '<h4>Delisted</h4><div class="st-empty">Bankrupt — no longer tradable.</div>';
    else {
      const pct = S.globalOwnedPct(c);
      const canAcq = pct >= 50;
      const acqCost = S.globalAcquireCost(G.game, c.id);
      own.innerHTML = '<h4>Acquisition</h4><div class="st-empty">You own ' + pct.toFixed(1) + '%. ' +
        (canAcq ? 'Buyout cost: <b>' + fmt$(isFinite(acqCost) ? acqCost : 0) + '</b> (premium ' + Math.round(((c.bidPremium || 1.15) - 1) * 100) + '%). A rival bidder may contest it.' : 'Reach 50%+ to acquire.') + '</div>' +
        '<div class="st-row" style="margin-top:6px"><button class="mini-btn acquire" data-stk-acquire="1" ' + (canAcq ? '' : 'disabled') + '>🚩 ' + (canAcq ? 'Acquire for ' + fmtCompact(isFinite(acqCost) ? acqCost : 0) : 'Acquire (need 50%)') + '</button></div>';
    }
  }
  const pctInp = $('stkPct');
  if (pctInp && document.activeElement !== pctInp) pctInp.value = String(stkPctVal);
  const pctSh = Math.min(Math.round(c.sharesOut * stkPctVal / 100), Math.max(0, c.sharesOut - c.sharesOwned));
  const pctCost = pctSh * c.price * (1 + S.GLOBAL_TRADE_FEE);
  const pctLabel = $('stkPctLabel');
  if (pctLabel) pctLabel.textContent = stkPctVal + '% ≈ ' + pctSh.toLocaleString() + ' sh · ' + fmtCompact(pctCost);
  drawStockChart(c);
  modal.classList.remove('hidden');
}
export function renderAll() {
  renderHeader(); renderQuests(); renderBuild(); renderSelected(); renderMarket(); renderRivals(); renderStocks(); renderCityTabs(); renderBuildingsList(); renderEventModal(); renderGlobalPage();
}

export function initPanels() {
  const gg = $('globalGrid');
  if (gg) gg.addEventListener('click', (ev: any) => {
    const b = (ev.target as any).closest('[data-gstock]');
    if (!b || b.disabled) return;
    const id = b.dataset.gstock, act = b.dataset.gact, amt = parseFloat(b.dataset.amt || '0');
    if (act === 'details') { G.openStockId = id; renderStockModal(); return; }
    if (act === 'buypct') {
      const pct = (G.globalBuyPct && G.globalBuyPct[id]) || 5;
      const r = S.buyGlobalPercent(G.game, id, pct);
      toast(r.ok ? (r.message || 'Bought!') : '⚠️ ' + (r.reason || 'Trade failed'), r.ok ? 'good' : 'bad');
      renderAll(); return;
    }
    if (act === 'divest') {
      const r = S.divestGlobalCompany(G.game, id, parseFloat(b.dataset.pct || '100'));
      toast(r.ok ? (r.message || 'Divested') : '⚠️ ' + (r.reason || 'Could not sell'), r.ok ? 'good' : 'bad');
      renderAll(); return;
    }
    const res = act === 'acquire' ? S.acquireGlobalCompany(G.game, id) : S.tradeGlobalStock(G.game, id, amt, act);
    toast(res.ok ? (res.message || 'Done') : '⚠️ ' + (res.reason || 'Trade failed'), res.ok ? 'good' : 'bad');
    renderAll();
  });
  if (gg) gg.addEventListener('input', (ev: any) => {
    const sl = (ev.target as any).closest && (ev.target as any).closest('[data-pct-slider]');
    if (!sl) return;
    const id = sl.dataset.pctSlider, pct = parseFloat(sl.value) || 0.5;
    G.globalBuyPct[id] = pct;
    const c = G.game.globalMarket.companies.find(v => v.id === id); if (!c) return;
    const sh = Math.min(Math.round(c.sharesOut * pct / 100), Math.max(0, c.sharesOut - c.sharesOwned));
    const cost = sh * c.price * (1 + S.GLOBAL_TRADE_FEE);
    const lbl = document.querySelector('[data-pct-label="' + id + '"]');
    if (lbl) lbl.textContent = pct + '% · ' + fmtCompact(sh) + ' sh · ' + fmtCompact(cost);
    const btn = sl.parentElement && sl.parentElement.querySelector('[data-gact="buypct"]');
    if (btn) btn.textContent = 'Buy ' + pct + '%';
  });
  const gs = $('gSearch');
  if (gs) gs.addEventListener('input', () => { G.globalQuery = gs.value || ''; renderGlobalPage(); });
  const gsec = $('gSector');
  if (gsec) gsec.addEventListener('change', () => { G.globalSector = gsec.value; renderGlobalPage(); });
  const gsrt = $('gSort');
  if (gsrt) gsrt.addEventListener('change', () => { G.globalSort = gsrt.value; renderGlobalPage(); });
  const mb = document.querySelector('.margin-box');
  if (mb) mb.addEventListener('click', (ev: any) => {
    const b = (ev.target as any).closest('[data-margin]');
    if (!b) return;
    const amt = parseFloat(b.dataset.amt || '0');
    const res = b.dataset.margin === 'borrow' ? S.borrowMargin(G.game, amt) : S.repayMargin(G.game, amt);
    toast(res.ok ? (res.message || 'Done') : '⚠️ ' + (res.reason || 'Trade failed'), res.ok ? 'good' : 'bad');
    renderAll();
  });
  const stkModal = $('stockModal');
  const closeStock = () => { G.openStockId = null; if (stkModal) stkModal.classList.add('hidden'); };
  const stkClose = $('stkClose'); if (stkClose) stkClose.addEventListener('click', closeStock);
  if (stkModal) stkModal.addEventListener('click', (ev: any) => { if (ev.target === stkModal) closeStock(); });
  const getOpenCo = () => G.openStockId ? G.game.globalMarket.companies.find(v => v.id === G.openStockId) : null;
  const runShareTrade = (fn: (c: any, shares: number) => any, pickMax?: boolean) => {
    const c = getOpenCo(); if (!c) return;
    const inp = $('stkShares');
    let shares = parseInt(inp && inp.value, 10) || 0;
    if (pickMax) {
      const floatLeft = Math.max(0, c.sharesOut - c.sharesOwned);
      shares = Math.min(Math.floor((G.game.cash || 0) / (Math.max(0.01, c.price) * (1 + S.GLOBAL_TRADE_FEE))), floatLeft);
      if (inp) inp.value = String(shares);
      if (shares < 1) { toast('⚠️ Not enough cash or float to buy.', 'bad'); return; }
    }
    if (shares < 1) { toast('⚠️ Enter a number of shares first.', 'bad'); return; }
    const res = fn(c, shares);
    toast(res.ok ? (res.message || 'Done') : '⚠️ ' + (res.reason || 'Trade failed'), res.ok ? 'good' : 'bad');
    renderAll();
  };
  const bind = (elId: string, fn: () => void) => { const el = $(elId); if (el) el.addEventListener('click', fn); };
  bind('stkBuy', () => runShareTrade((c, sh) => S.tradeGlobalShares(G.game, c.id, sh, 'buy')));
  bind('stkBuyMax', () => runShareTrade((c, sh) => S.tradeGlobalShares(G.game, c.id, sh, 'buy'), true));
  const stkPctEl = $('stkPct');
  if (stkPctEl) stkPctEl.addEventListener('input', () => { stkPctVal = parseFloat(stkPctEl.value) || 0.5; renderStockModal(); });
  bind('stkBuyPct', () => {
    const c = getOpenCo(); if (!c) return;
    const res = S.buyGlobalPercent(G.game, c.id, stkPctVal);
    toast(res.ok ? (res.message || 'Bought!') : '⚠️ ' + (res.reason || 'Trade failed'), res.ok ? 'good' : 'bad');
    renderAll();
  });
  bind('stkSell', () => runShareTrade((c, sh) => S.tradeGlobalShares(G.game, c.id, sh, 'sell')));
  bind('stkShort', () => runShareTrade((c, sh) => S.shortGlobalShares(G.game, c.id, sh)));
  bind('stkCover', () => runShareTrade((c, sh) => S.coverGlobalShares(G.game, c.id, sh)));
  bind('stkPlaceOrder', () => {
    const c = getOpenCo(); if (!c) return;
    const side = ($('stkOrdSide') || {}).value || 'buy';
    const type = ($('stkOrdType') || {}).value || 'limit';
    const shares = parseInt(($('stkOrdShares') || {}).value, 10) || 0;
    const trigger = parseFloat(($('stkOrdTrigger') || {}).value) || 0;
    const res = S.placeGlobalOrder(G.game, c.id, side, type, shares, trigger);
    toast(res.ok ? (res.message || 'Order placed') : '⚠️ ' + (res.reason || 'Order failed'), res.ok ? 'good' : 'bad');
    renderAll();
  });
  const stkOrdersEl = $('stkOrders');
  if (stkOrdersEl) stkOrdersEl.addEventListener('click', (ev: any) => {
    const b = (ev.target as any).closest('[data-cancelorder]');
    if (!b) return;
    const res = S.cancelGlobalOrder(G.game, b.dataset.cancelorder);
    toast(res.ok ? (res.message || 'Order cancelled') : '⚠️ ' + (res.reason || 'Could not cancel'), res.ok ? 'good' : 'bad');
    renderAll();
  });
  const ownPanel = $('stkOwnPanel');
  if (ownPanel) ownPanel.addEventListener('click', (ev: any) => {
    const dv = (ev.target as any).closest('[data-stk-divest]');
    if (dv && !dv.disabled) {
      const c = getOpenCo(); if (!c) return;
      const res = S.divestGlobalCompany(G.game, c.id, parseFloat(dv.dataset.stkDivest || '100'));
      toast(res.ok ? (res.message || 'Divested') : '⚠️ ' + (res.reason || 'Could not sell'), res.ok ? 'good' : 'bad');
      renderAll(); return;
    }
    const b = (ev.target as any).closest('[data-stk-acquire]');
    if (!b || b.disabled) return;
    const c = getOpenCo(); if (!c) return;
    const res = S.acquireGlobalCompany(G.game, c.id);
    toast(res.ok ? (res.message || 'Acquired!') : '⚠️ ' + (res.reason || 'Acquisition failed'), res.ok ? 'good' : 'bad');
    renderAll();
  });
  const syncJumpOffset = () => {
    const bar = $('topbar'), nav = $('jumpNav');
    const topH = bar ? Math.round(bar.getBoundingClientRect().height) : 74;
    document.documentElement.style.setProperty('--topbarH', topH + 'px');
    if (nav) document.documentElement.style.setProperty('--jumpOffset', (topH + nav.offsetHeight + 8) + 'px');
  };
  syncJumpOffset();
  requestAnimationFrame(syncJumpOffset);
  window.addEventListener('resize', syncJumpOffset);
  const bl = $('buildingsList');
  if (bl) bl.addEventListener('click', (ev: any) => {
    const b = (ev.target as any).closest('[data-goto]');
    if (!b) return;
    const f = G.game.facilities.find(v => v.id === b.dataset.goto);
    if (!f) return;
    if ((f.cityId || 0) !== G.currentCity) G.currentCity = f.cityId || 0;
    G.selectedFacilityId = f.id; G.selectedTile = null;
    goToFacility(f);
    renderAll();
    document.getElementById('selectedCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.querySelectorAll('[data-jump]').forEach((b: any) => {
    b.addEventListener('click', () => {
      const el = document.getElementById(b.dataset.jump);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
// ---------- Build palette events ----------
$('buildGrid').addEventListener('click', ev => {
  const card = (ev.target as any).closest('[data-build]');
  if (!card) return;
  const idx = parseInt(card.dataset.build, 10);
  const opt = S.ALL_BUILD[idx];
  if (G.game.cash < opt.cost) { toast('💸 ' + opt.type + ' costs ' + fmt$(opt.cost) + ' — not enough cash yet.', 'bad'); return; }
  G.selectedBuildIdx = idx;
  G.selectedFacilityId = null; G.selectedTile = null;
  $('placeName').textContent = (opt.emoji || '') + ' ' + opt.type + (opt.product ? ' · ' + S.P[opt.product].name : '') + ' — ' + fmt$(opt.cost);
  $('placeHint').classList.remove('hidden');
  canvas.style.cursor = 'crosshair';
  renderBuild(); renderSelected();
  toast('🏗️ Placing: ' + opt.type + ' — click an empty plot. Busy centre tiles are gold for stores.', 'info');
});
$('buildFilters').addEventListener('click', ev => {
  const b = (ev.target as any).closest('[data-filter]');
  if (!b) return;
  G.buildFilter = b.dataset.filter;
  document.querySelectorAll('#buildFilters button').forEach(x => x.classList.toggle('active', x === b));
  renderBuild();
});

// Phase 2 delegations: city tabs, research, stocks
$('cityTabs').addEventListener('click', ev => {
  const b = (ev.target as any).closest('[data-city]');
  if (!b) return;
  const id = parseInt(b.dataset.city, 10);
  if (b.dataset.locked) {
    const r = S.unlockCity(G.game, id);
    toast(r.ok ? S.CITIES[id].emoji + ' Welcome to ' + S.CITIES[id].name + '! ' + S.CITIES[id].blurb : '⚠️ ' + r.reason, r.ok ? 'good' : 'bad');
    if (!r.ok) return;
  }
  G.currentCity = id;
  const f = G.game.facilities.find(v => v.id === G.selectedFacilityId);
  if (f && (f.cityId || 0) !== G.currentCity) G.selectedFacilityId = null;
  G.selectedTile = null;
  renderAll();
});
$('marketTable').addEventListener('click', ev => {
  const b = (ev.target as any).closest('[data-research]');
  if (!b) return;
  const r = S.startResearch(G.game, b.dataset.research);
  toast(r.ok ? (r.message || '🔬 Research started.') : '⚠️ ' + (r.reason || 'Research failed'), r.ok ? 'good' : 'bad');
  if (r.ok) renderAll();
});
$('stocksList').addEventListener('click', ev => {
  const b = (ev.target as any).closest('[data-stock]');
  if (!b || b.disabled) return;
  const corp = b.dataset.stock, act = b.dataset.act, amt = parseFloat(b.dataset.amt || '0');
  let res;
  if (act === 'takeover') res = S.takeoverRival(G.game, corp);
  else if (act === 'issue') res = S.issueShares(G.game, amt);
  else res = S.tradeStock(G.game, corp, amt, act);
  toast(res.ok ? (res.message || '🚨 Takeover complete!') : '⚠️ ' + (res.reason || 'Trade failed'), res.ok ? 'good' : 'bad');
  renderAll();
});
}

export function findEmptyTile(prefer: any, exclude?: Set<string>) {
  // Cost-aware picker (used by Quick-start): best traffic trade-off after land price/buyout.
  const owned = new Set((G.game.ownedLand || []).filter(o => (o.cityId || 0) === G.currentCity).map(o => o.x + ',' + o.y));
  const neutralKeys = new Set((G.game.neutrals || []).filter(n => (n.cityId || 0) === G.currentCity).map(n => n.x + ',' + n.y));
  const landCostOf = (x: number, y: number) => owned.has(x + ',' + y) ? 0 : neutralKeys.has(x + ',' + y) ? S.landBuyoutPrice(x, y, G.currentCity) : S.landPrice(x, y, G.currentCity);
  const scored: { x: number; y: number; score: number }[] = [];
  for (let y = 0; y < S.MAP_H; y++) for (let x = 0; x < S.MAP_W; x++) {
    if (facilityAt(x, y) || rivalFacilityAt(x, y) || isRivalTile(x, y)) continue;
    if (exclude && exclude.has(x + ',' + y)) continue;
    const t = S.trafficAt(x, y, G.currentCity);
    const landPenalty = landCostOf(x, y) / 3000000;
    const score = prefer === 'busy' ? t - landPenalty
      : prefer === 'quiet' ? -t - landPenalty - (x + (S.MAP_H - 1 - y)) * 0.002 // cluster SW for supply chains
      : -Math.abs(t - 1.0) - landPenalty;
    scored.push({ x, y, score });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}
$('btnQuick').addEventListener('click', () => {
  cancelPlacing(); // build in the city currently being viewed
  const plan = [
    { type: 'Farm', product: 'wheat', where: 'quiet' },
    { type: 'Factory', product: 'flour', where: 'quiet' },
    { type: 'Bakery', product: 'bread', where: 'quiet' },
    { type: 'Store', product: 'bread', where: 'busy' },
  ];
  // Preflight: pick all plots first (reserving them) and total buildings + land.
  // If anything is unaffordable/unavailable, warn and build NOTHING (atomic package).
  const ownedTile = (G.game.ownedLand || []).find(o => (o.cityId || 0) === G.currentCity) || null;
  const reserved = new Set<string>();
  const picks: { idx: number; x: number; y: number; landCost: number }[] = [];
  let buildingTotal = 0, landTotal = 0;
  for (const step of plan) {
    const idx = S.ALL_BUILD.findIndex(o => o.type === step.type && o.product === step.product);
    const tile = idx >= 0 ? (step === plan[0] && ownedTile ? { x: ownedTile.x, y: ownedTile.y } : findEmptyTile(step.where, reserved)) : null;
    if (!tile || idx < 0) {
      toast('⚠️ Quick-start cancelled: not enough free plots in ' + S.CITIES[G.currentCity].name + '. Nothing was built.', 'bad');
      return;
    }
    reserved.add(tile.x + ',' + tile.y);
    const owned = (G.game.ownedLand || []).some(o => (o.cityId || 0) === G.currentCity && o.x === tile.x && o.y === tile.y);
    const neutral = (G.game.neutrals || []).some(n => (n.cityId || 0) === G.currentCity && n.x === tile.x && n.y === tile.y);
    const landCost = owned ? 0 : neutral ? S.landBuyoutPrice(tile.x, tile.y, G.currentCity) : S.landPrice(tile.x, tile.y, G.currentCity);
    picks.push({ idx, x: tile.x, y: tile.y, landCost });
    buildingTotal += S.ALL_BUILD[idx].cost;
    landTotal += landCost;
  }
  const totalCost = buildingTotal + landTotal;
  if (G.game.cash < totalCost) {
    toast('⚠️ Quick-start needs $' + Math.round(totalCost).toLocaleString() + ' total ($' + buildingTotal.toLocaleString() + ' buildings + $' + Math.round(landTotal).toLocaleString() + ' land) — you have ' + fmt$(G.game.cash) + '. Nothing was built.', 'bad');
    return;
  }
  let last: any = null, failed = 0;
  picks.forEach(p => {
    const res = S.buildFacility(G.game, p.idx, p.x, p.y, G.currentCity);
    if (res.ok) last = res.facility; else failed++;
  });
  if (last) { G.selectedFacilityId = last.id; toast('⚡ Bread chain built in ' + S.CITIES[G.currentCity].name + ': 🌾 Farm → 🏭 Flour → 🍞 Bakery → 🏪 Store in the centre. Watch it sell!', 'good'); }
  if (failed) toast('⚠️ Could not build the whole chain (cash/plots). Build the rest manually.', 'bad');
  renderAll();
});
