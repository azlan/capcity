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
    if (unlocked) return '<button class="citytab' + (i === G.currentCity ? ' active' : '') + '" data-city="' + i + '">' + c.emoji + ' ' + c.name + ' · ' + count + '🏢' + (rcount ? ' · ' + rcount + '🦖' : '') + '</button>';
    return '<button class="citytab locked" data-city="' + i + '" data-locked="1">🔒 ' + c.emoji + ' ' + c.name + ' · ' + fmt$(c.unlockCost) + '</button>';
  }).join('') + '<span class="muted" style="align-self:center">' + S.CITIES[G.currentCity].blurb + '</span>';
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

export function renderGlobalPage() {
  const gm = G.game.globalMarket;
  const idxEl = $('gpIndex');
  if (!gm || !idxEl) return;
  idxEl.textContent = Math.round(gm.index).toLocaleString();
  const id = gm.prevIndex ? (gm.index - gm.prevIndex) / gm.prevIndex * 100 : 0;
  $('gpIndexChg').innerHTML = Math.abs(id) < 0.005 ? '' : '<span class="gc-chg ' + (id >= 0 ? 'up' : 'down') + '">' + (id >= 0 ? '▲ +' : '▼ ') + id.toFixed(2) + '%</span>';
  let port = 0, basis = 0;
  gm.companies.forEach(c => {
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
  grid.innerHTML = gm.companies.map(c => {
    const recent = (gm.news || []).find(n => n.companyId === c.id && G.game.day - n.day <= 10);
    const newsLine = recent ? '<div class="gc-newsline ' + recent.kind + '">' + recent.text + '</div>' : '';
    const hist = c.history && c.history.length ? c.history : [c.price];
    const min = Math.min.apply(null, hist), max = Math.max.apply(null, hist);
    const span = (max - min) || 1;
    const pts = hist.map((v, i) => ((i / Math.max(1, hist.length - 1)) * 118).toFixed(1) + ',' + (31 - ((v - min) / span) * 26).toFixed(1)).join(' ');
    const rising = hist[hist.length - 1] >= hist[0];
    const sparkCol = rising ? '#1e9e62' : '#d64545';
    const pct = S.globalOwnedPct(c);
    const dayPct = c.prevPrice ? (c.price - c.prevPrice) / c.prevPrice * 100 : 0;
    const pctTag = '<span class="gc-chg ' + (dayPct >= 0 ? 'up' : 'down') + '">' + (dayPct >= 0 ? '▲ +' : '▼ ') + dayPct.toFixed(2) + '%</span>';
    const val = c.acquired ? c.sharesOut * c.price : c.sharesOwned * c.price;
    const pnl2 = val - c.costBasis;
    const owned = c.sharesOwned ? '<div class="gc-meta"><span>You own <b>' + pct.toFixed(1) + '%</b> (' + c.sharesOwned.toLocaleString() + ' sh · ' + fmtCompact(val) + ')</span><span>P&amp;L <b style="color:' + (pnl2 >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (pnl2 >= 0 ? '+' : '') + fmtCompact(pnl2) + '</b></span></div>' : '';
    let actions = '';
    if (c.acquired) {
      actions = '<div class="gc-owned">✅ Wholly-owned subsidiary · earning +' + fmt$(c.baseProfit) + '/day</div>';
    } else {
      const canAcq = pct >= 50;
      const acqCost = S.globalAcquireCost(G.game, c.id);
      actions = '<div class="gc-btns">' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="buy" data-amt="250000">Buy $250K</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="buy" data-amt="1000000">Buy $1M</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="sell" data-amt="250000"' + (c.sharesOwned ? '' : ' disabled') + '>Sell $250K</button>' +
        '<button class="mini-btn" data-gstock="' + c.id + '" data-gact="sell" data-amt="' + Math.max(1, Math.round(c.sharesOwned * c.price)) + '"' + (c.sharesOwned ? '' : ' disabled') + '>Sell all</button>' +
        '<button class="mini-btn acquire" data-gstock="' + c.id + '" data-gact="acquire" data-amt="0"' + (canAcq ? '' : ' disabled') + ' title="' + (canAcq ? 'Buy out remaining shareholders at +15% premium' : 'Own 50%+ to acquire') + '">🚩 ' + (canAcq ? 'Acquire ' + fmtCompact(isFinite(acqCost) ? acqCost : 0) : 'Acquire (need 50%)') + '</button>' +
        '</div>';
    }
    return '<div class="gcard' + (c.acquired ? ' acq' : '') + '">' +
      '<div class="gc-top"><span class="gc-emoji">' + c.emoji + '</span><span class="gc-name"><b>' + c.name + '</b><span>' + c.sector + ' · ' + c.country + '</span></span><span class="gc-tick">' + c.ticker + '</span></div>' +
      '<div class="gc-mid"><span class="gc-price"><strong>' + fmtStock(c.price) + '</strong>' + pctTag + '</span>' +
      '<svg class="gc-spark" viewBox="0 0 118 34" preserveAspectRatio="none"><polyline fill="none" stroke="' + sparkCol + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/></svg></div>' +
      '<div class="gc-meta"><span>Div yield <b>' + (c.dividendYield * 100).toFixed(1) + '%</b></span><span>Mkt cap <b>' + fmtCompact(c.sharesOut * c.price) + '</b></span><span>Profit ~<b>' + fmtCompact(c.baseProfit) + '/d</b></span></div>' +
      '<div class="gc-own' + (c.acquired ? ' full' : '') + '"><div style="width:' + Math.min(100, pct) + '%"></div></div>' + owned + newsLine + actions +
      '</div>';
  }).join('');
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
    const res = act === 'acquire' ? S.acquireGlobalCompany(G.game, id) : S.tradeGlobalStock(G.game, id, amt, act);
    toast(res.ok ? (res.message || 'Done') : '⚠️ ' + (res.reason || 'Trade failed'), res.ok ? 'good' : 'bad');
    if (res.ok) renderAll();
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
