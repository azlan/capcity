import * as S from '../sim/index.js';
import { G, SAVE_KEY } from './app-state.js';
import { $, fmt$ } from './format.js';
import { toast, addNews, processNotices } from './feedback.js';
import { draw, cancelPlacing } from './map.js';
import { project } from './iso.js';
import { renderHeader, renderQuests, renderBuild, renderMarket, renderRivals, renderStocks, renderCityTabs, renderBuildingsList, renderEventModal, renderGlobalPage, renderAll, initPanels } from './panels.js';
import { renderSelected, isSliderHeld } from './panel-selected.js';

const SPEEDS = [0, 650, 260, 110];

let lastSaveAtMs = 0;
let saveWarned = false;
function storedRev(): number {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return 0;
    const p = JSON.parse(raw);
    return p && typeof p === 'object' && 'state' in p ? (p.rev || 0) : 0;
  } catch { return 0; }
}
function saveGame(showToast) {
  try {
    if (storedRev() > G.saveRev) { // another tab saved newer progress: refuse to clobber it
      if (!saveWarned) { saveWarned = true; toast('⚠️ Another tab saved newer progress — this tab will not overwrite it. Reload to continue from the newer save.', 'bad'); }
      return;
    }
    const rev = G.saveRev + 1;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ rev, savedAt: Date.now(), state: G.game }));
    G.saveRev = rev;
    lastSaveAtMs = Date.now();
    if (showToast) toast('💾 Game saved. Come back any time — Load is automatic.', 'good');
  } catch (e) { toast('Could not save: storage unavailable.', 'bad'); }
}

// Save on unload (F5 / tab close) so a casual refresh never loses progress since the last autosave (pagehide also covers bfcache/mobile).
let lastUnloadAtMs = 0;
const saveOnUnload = () => { const n = Date.now(); if (n - lastUnloadAtMs > 1000) { lastUnloadAtMs = n; saveGame(false); } };
window.addEventListener('storage', (ev: any) => {
  if (ev.key !== SAVE_KEY || !ev.newValue) return;
  try {
    const p = JSON.parse(ev.newValue);
    const rev = p && typeof p === 'object' && 'state' in p ? (p.rev || 0) : 0;
    if (rev > G.saveRev && !saveWarned) { saveWarned = true; toast('⚠️ Another tab saved newer progress — reload the page to load it.', 'bad'); }
  } catch { /* ignore malformed */ }
});
window.addEventListener('beforeunload', saveOnUnload);
window.addEventListener('pagehide', saveOnUnload);

// ---------- Header controls ----------
document.querySelectorAll('[data-speed]').forEach((b: any) => {
  b.addEventListener('click', () => setSpeed(parseInt(b.dataset.speed, 10)));
});
function setSpeed(i) {
  G.speedIdx = i;
  document.querySelectorAll('[data-speed]').forEach((b: any) => b.classList.toggle('active', parseInt(b.dataset.speed, 10) === i));
  G.lastTickAt = performance.now();
}
$('btnLoan').addEventListener('click', () => {
  if (G.game.debt >= 7500000) { toast('🏦 Credit limit reached ($7.5M). Grow net worth to borrow more — or repay first.', 'bad'); return; }
  S.takeLoan(G.game);
  renderAll();
});
function setPage(page: 'city' | 'global'): void {
  G.page = page;
  $('cityPage').classList.toggle('hidden', page !== 'city');
  $('globalPage').classList.toggle('hidden', page !== 'global');
  document.querySelectorAll('.viewtab').forEach((b: any) => b.classList.toggle('active', b.dataset.page === page));
  renderAll();
}
document.querySelectorAll('.viewtab').forEach((b: any) => b.addEventListener('click', () => setPage(b.dataset.page)));
$('btnRepay').addEventListener('click', () => {
  if (S.repayLoan(G.game)) toast('🏦 Loan repaid. Interest saved!', 'good');
  renderAll();
});
$('btnSave').addEventListener('click', () => saveGame(true));
$('btnReset').addEventListener('click', () => {
  if (!confirm('Start a brand-new company? Your saved game will be erased.')) return;
  localStorage.removeItem(SAVE_KEY);
  G.game = S.createState();
  G.selectedFacilityId = null; G.selectedTile = null; G.endShown = false;
  G.currentCity = 0; G.buildFilter = 'all';
  document.querySelectorAll('#buildFilters button').forEach((x: any) => x.classList.toggle('active', x.dataset.filter === 'all'));
  cancelPlacing();
  $('newsList').innerHTML = '';
  addNews('🏙️ A new CEO takes over CapCity Tools Ltd. Starting cash $750,000. Good luck!', 'info');
  $('endModal').classList.add('hidden');
  setSpeed(1);
  renderAll();
  toast('🌱 New company founded. Build a store first — or hit ⚡ Quick-start!', null);
});
$('btnHelp').addEventListener('click', () => $('helpModal').classList.remove('hidden'));
$('btnHelpClose').addEventListener('click', () => $('helpModal').classList.add('hidden'));
$('helpModal').addEventListener('click', (ev: any) => { if (ev.target === $('helpModal')) $('helpModal').classList.add('hidden'); });
$('btnEndContinue').addEventListener('click', () => {
  $('endModal').classList.add('hidden');
  if (G.game.gameOver) { // bailout: forgiving the overdraft lets a bankrupt company actually continue
    G.game.gameOver = false;
    if (G.game.cash < 0) G.game.cash = 0;
    toast('🛟 Bailout! Creditors forgave the overdraft — you are back at $0 cash. Trade carefully.', 'good');
  }
});
$('btnEndRestart').addEventListener('click', () => $('btnReset').click());

document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') {
    const hm = $('helpModal');
    if (hm && !hm.classList.contains('hidden')) hm.classList.add('hidden');
    else if (G.selectedBuildIdx !== null) cancelPlacing();
    else { G.selectedFacilityId = null; G.selectedTile = null; renderSelected(); }
  }
  if (ev.key === ' ' && !/INPUT|BUTTON/.test((document.activeElement as any)?.tagName ?? '')) { ev.preventDefault(); setSpeed(G.speedIdx === 0 ? 1 : 0); }
  if (ev.key === '1') setSpeed(1); if (ev.key === '2') setSpeed(2); if (ev.key === '3') setSpeed(3); if (ev.key === '0') setSpeed(0);
});

function showEnd(title, text) {
  $('endTitle').textContent = title;
  $('endText').textContent = text;
  $('endModal').classList.remove('hidden');
}

// ---------- Main loop ----------
function tick() {
  S.simulateDay(G.game);
  const byFac = {};
  G.game.salePops.forEach(p => {
    if (!byFac[p.facilityId]) byFac[p.facilityId] = { amount: 0, units: 0 };
    byFac[p.facilityId].amount += p.amount; byFac[p.facilityId].units += p.units;
  });
  G.game.salePops = [];
  const now = performance.now();
  Object.keys(byFac).slice(0, 8).forEach(id => {
    const f = G.game.facilities.find(v => v.id === id);
    if (!f || (f.cityId || 0) !== G.currentCity) return;
    G.pops.push({ facilityId: id, text: '+' + fmt$(byFac[id].amount), born: now });
  });
  if (G.pops.length > 40) G.pops = G.pops.slice(-40);
  processNotices();
  const dragging = isSliderHeld();
  renderHeader(); renderQuests(); renderMarket(); renderRivals(); renderStocks(); renderCityTabs(); renderBuildingsList(); renderEventModal(); renderGlobalPage();
  if (!dragging) renderSelected(); else renderBuild();
  if (G.game.day % 10 === 0 && Date.now() - lastSaveAtMs >= 60000) saveGame(false); // autosave at most 1x/min real time (crash cover); F5/manual saves are immediate
  if (!G.endShown && G.game.won && !G.game.winModalShown) {
    G.endShown = true;
    G.game.winModalShown = true; // show once per save — never nag on reload
    showEnd('🏆 You are a Tycoon!', 'Net worth $250M reached on Day ' + G.game.day + ' (' + S.monthName(G.game.day) + '). ' +
      'Lifetime sales ' + fmt$(G.game.stats.totalSales) + ' · best day profit ' + fmt$(G.game.stats.bestDayProfit) + '. Keep playing in sandbox mode, or start a faster run and beat your day count!');
    saveGame(false);
  }
  if (!G.endShown && G.game.gameOver && !G.game.bankruptModalShown) {
    G.endShown = true;
    G.game.bankruptModalShown = true;
    showEnd('💸 Bankrupt', 'The creditors shut you down on Day ' + G.game.day + '. Final net worth ' + fmt$(S.netWorth(G.game)) + ', lifetime sales ' + fmt$(G.game.stats.totalSales) + '. Tip: integrate early, advertise, and never let cash go far below zero — loans are for expanding winners, not rescuing losers.');
    saveGame(false);
  }
}
let loopErrorShown = false;
function reportLoopError(e: any): void {
  if (!loopErrorShown) { loopErrorShown = true; console.error(e); toast('⚠️ Internal error (game continues) — see console. Consider 💾 Save + reload.', 'bad'); }
}
function loop(now) {
  try {
    const interval = SPEEDS[G.speedIdx];
    if (interval > 0 && now - G.lastTickAt >= interval && !G.game.gameOver) {
      G.lastTickAt = now;
      tick();
    }
  } catch (e) { reportLoopError(e); }
  requestAnimationFrame(drawNow);
}
function drawNow(t) { try { draw(t); } catch (e) { reportLoopError(e); } requestAnimationFrame(loop); } // single rAF chain: loop -> drawNow -> loop

initPanels();

// ---------- Init ----------
if (G.game.facilities.length === 0 && G.game.day === 1) {
  addNews('🏙️ Welcome to CapCity! You have $750,000 and an empty enterprise. Build a Store in the busy centre — or tap ⚡ Quick-start for a whole Bread supply chain.', 'info');
} else {
  addNews('💾 Welcome back! Game loaded — Day ' + G.game.day + '. Traffic lights are green.', 'info');
  G.game.notices = [];
}
renderAll();
draw(performance.now()); // paint immediately (also helps headless screenshots)
// End-of-game popups show once per save. Legacy saves that already reached an ending are marked
// as seen silently so the modal does not reappear on every reload.
if (G.game.won && !G.game.winModalShown) { G.game.winModalShown = true; saveGame(false); }
if (G.game.gameOver && !G.game.bankruptModalShown) { // explain a loaded bankrupt save once
  G.game.bankruptModalShown = true;
  G.endShown = true;
  showEnd('💸 Bankrupt', 'This saved company went bankrupt on Day ' + G.game.day + '. Final net worth ' + fmt$(S.netWorth(G.game)) + '. Click Keep playing for a bailout back to $0 cash, or start over with New game.');
  saveGame(false);
}
requestAnimationFrame(loop);
setTimeout(() => toast('👋 Tip: hit ⚡ Quick-start to build a whole Bread chain instantly, then experiment!', null), 600);
if (new URLSearchParams(location.search).has('quick')) { $('btnQuick').click(); setSpeed(3); draw(performance.now()); } // demo link: ?quick=1
if (new URLSearchParams(location.search).has('showcase')) { // demo link: ?showcase=1 — one of every building type
  G.game.cash += 400000;
  const plan: any[] = [['Forestry','timber',1,1],['Mine','iron',2,1],['Oil Well','crude',3,1],['Mine','copper',4,1],['Auto Plant','autos',5,1],['TV Station',null,6,1],['Newspaper',null,7,1],['R&D Lab',null,6,2],['Ad Agency',null,7,2],['Apartment Building',null,5,3],['Office Building',null,6,3],['Condo Development',null,7,3],['Store','electronics',6,4],['Showroom','autos',7,4],['Store','bread',8,4]];
  let lastId: string | null = null;
  plan.forEach(p => {
    const idx = S.ALL_BUILD.findIndex(o => o.type === p[0] && o.product === p[1]);
    const r = S.buildFacility(G.game, idx, p[2], p[3], 0);
    if (r.ok) lastId = r.facility!.id;
  });
  if (lastId) G.selectedFacilityId = lastId;
  setSpeed(2); renderAll(); draw(performance.now());
}
