/* Isometric city map: blocks, avenues, traffic, painter-ordered tiles/buildings.
   Logical plots stay the 12x9 grid (see iso.ts); only rendering is iso. */
import * as S from '../sim/index.js';
import { G } from './app-state.js';
import { $, fmt$, KIND_COLOR } from './format.js';
import { toast } from './feedback.js';
import { bindCtx, hash01, circle, drawTree, drawIcon, roundRect, seasonTone } from './primitives.js';
import { project, unproject, tileDiamond, polyFill, polyPath, isoBox, faceQuad, getZoom, setZoom, resetCamera, getPan, setPan, setCanvasSize } from './iso.js';
import { drawBuilding, drawRivalBuilding, drawNeutralBuilding, drawPlayerLabel, drawRivalLabel, resetLabelRects } from './map-buildings.js';
import { renderAll, renderBuild } from './panels.js';
import { renderSelected } from './panel-selected.js';

export const canvas = $('map');
const ctx = canvas.getContext('2d');
bindCtx(ctx);

let userZoomed = false;
let cssW = 960, cssH = 720, dprScale = 1;
export function resizeCanvas(): void {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  cssW = Math.round(rect.width); cssH = Math.round(rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  dprScale = w / cssW;
  setCanvasSize(cssW, cssH);
}
resizeCanvas();
window.addEventListener('resize', () => { resizeCanvas(); if (!userZoomed) { resetCamera(); syncZoomLabel(); } });

export function facilityAt(x: number, y: number) {
  return G.game.facilities.find(f => f.x === x && f.y === y && (f.cityId || 0) === G.currentCity);
}
export function rivalFacilityAt(x: number, y: number) {
  for (const r of G.game.rivals) {
    const f = (r.facilities || []).find(f => (f.cityId || 0) === G.currentCity && f.x === x && f.y === y);
    if (f) return { rival: r, facility: f };
  }
  return null;
}
export const RIVAL_TILES = [
  { x: 0, y: 0, emoji: '🦖' }, { x: 23, y: 0, emoji: '🚀' }, { x: 0, y: 17, emoji: '🎩' },
];
export function isRivalTile(x: number, y: number): boolean {
  return G.currentCity === 0 && RIVAL_TILES.some(t => t.x === x && t.y === y);
}
function districtColor(x: number, y: number): string {
  if (x >= 22) return '#cbd7e4';             // port & industry: cool slate
  if (x <= 1) return '#b2d49c';              // leafy suburbs: soft green
  const t = S.trafficAt(x, y, G.currentCity);
  if (t > 1.25) return '#f7e8c4';            // city centre: warm sandstone
  if (t > 0.95) return '#f0ecd0';            // high street: pale cream
  return '#d5e6c2';                          // residential: sage
}

// Irregular blocks over the logical plots (bands with staggered segment widths).
const BLOCK_BANDS = [
  { y0: 0, y1: 3, segs: [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]] },
  { y0: 3, y1: 6, segs: [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]] },
  { y0: 6, y1: 9, segs: [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]] },
  { y0: 9, y1: 12, segs: [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]] },
  { y0: 12, y1: 15, segs: [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]] },
  { y0: 15, y1: 18, segs: [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]] },
]; // vertical streets align at gx = 3,6,9,... in every band so roads (and car lanes) are continuous
interface CityBlock { x0: number; x1: number; y0: number; y1: number; idx: number }
const BLOCKS: CityBlock[] = [];
BLOCK_BANDS.forEach(b => b.segs.forEach(sg => BLOCKS.push({ x0: sg[0], x1: sg[1], y0: b.y0, y1: b.y1, idx: BLOCKS.length })));
function blockAt(x: number, y: number): CityBlock | undefined {
  return BLOCKS.find(b => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1);
}
function blockPoly(b: CityBlock, shrink = 0.09) {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const sx = (b.x1 - b.x0) * shrink / 2, sy = (b.y1 - b.y0) * shrink / 2;
  return [project(b.x0 + sx, b.y0 + sy), project(b.x1 - sx, b.y0 + sy), project(b.x1 - sx, b.y1 - sy), project(b.x0 + sx, b.y1 - sy)];
}

// ---------- Ambient traffic in grid space (avenues are grid lines) ----------
const CAR_COLORS = ['#d64545', '#3a78e8', '#f4f6fa', '#ffd23f', '#2a9d8f', '#8a94a6', '#e56399'];
// ---------- Tile decorations ----------
function drawParkingLot(x: number, y: number): void {
  const pts = [project(x + 0.14, y + 0.52), project(x + 0.88, y + 0.52), project(x + 0.88, y + 0.92), project(x + 0.14, y + 0.92)];
  polyFill(ctx, pts, '#6a7078');
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.2;
  for (let i = 1; i < 6; i++) {
    const gx = x + 0.14 + i * 0.125;
    const p1 = project(gx, y + 0.55), p2 = project(gx, y + 0.9);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }
  for (let i = 0; i < 2; i++) {
    if (hash01(x * 3 + y * 7 + i * 13) >= 0.8) continue;
    const gx = x + 0.24 + i * 0.34 + hash01(i * 7 + y) * 0.08;
    const p = project(gx, y + 0.72);
    const q = project(gx + 0.1, y + 0.72);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
    ctx.fillStyle = ['#d64545', '#3a78e8', '#f4f6fa', '#8a94a6'][Math.floor(hash01(i * 17 + x) * 4) % 4];
    roundRect(-8, -3.5, 16, 7, 3); ctx.fill();
    ctx.restore();
  }
}
function drawContainers(x: number, y: number): void {
  const cols = ['#c75b39', '#3a7ca5', '#7fb069'];
  const h1 = hash01(x * 91 + y * 57);
  const c1 = cols[Math.floor(h1 * 3) % 3];
  isoBox(ctx, x + 0.14, y + 0.42, x + 0.52, y + 0.72, 7, { top: c1, left: c1, right: c1 });
  isoBox(ctx, x + 0.16, y + 0.44, x + 0.5, y + 0.7, 13, { top: cols[(Math.floor(h1 * 3) + 1) % 3], left: cols[(Math.floor(h1 * 3) + 1) % 3], right: cols[(Math.floor(h1 * 3) + 1) % 3] });
}
function drawWater(x: number, y: number, now: number): void {
  polyFill(ctx, tileDiamond(x, y, 0.05), '#5aa7d6');
  const c = project(x + 0.5, y + 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i++) {
    const wy = c.y - 6 + i * 12 + Math.sin(now / 800 + i + y) * 1.6;
    ctx.beginPath(); ctx.arc(c.x - 8 + i * 14, wy, 8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
}
function drawRivalHQ(x: number, y: number, i: number): void {
  const r = G.game.rivals[i];
  const box = isoBox(ctx, x + 0.18, y + 0.18, x + 0.84, y + 0.84, 32, { top: 'rgba(0,0,0,.25)', left: r.color, right: 'rgba(0,0,0,.3)' });
  for (let ix2 = 0; ix2 < 3; ix2++) for (let iy2 = 0; iy2 < 2; iy2++) {
    const lit = hash01(x * 13 + ix2 * 7 + iy2 * 17) < 0.5;
    faceQuad(ctx, box.leftFace, 0.12 + ix2 * 0.28, 0.3 + ix2 * 0.28, 0.3 + iy2 * 0.3, 0.48 + iy2 * 0.3, lit ? '#ffe9a8' : 'rgba(255,255,255,.35)');
  }
  drawIcon(box.front.x, box.front.y - 16, 11, RIVAL_TILES[i].emoji, 15);
  const nm = r.name.split(' ')[0].toUpperCase();
  const fv = project(x + 1, y + 1);
  ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lw2 = ctx.measureText(nm).width + 12;
  ctx.fillStyle = 'rgba(18,24,38,.8)'; roundRect(fv.x - lw2 / 2, fv.y + 1, lw2, 13, 6); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(nm, fv.x, fv.y + 8);
}

// ---------- Main draw ----------
export function draw(now: number): void {
  ctx.setTransform(dprScale, 0, 0, dprScale, 0, 0); // camera/drawing in CSS px; backing store is DPR-scaled
  // backdrop: deep teal "diorama table" with vignette + faint dot grid
  const grad = ctx.createLinearGradient(0, 0, 0, cssH);
  grad.addColorStop(0, '#2a4f5c'); grad.addColorStop(0.55, '#1d3b46'); grad.addColorStop(1, '#122832');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, cssW, cssH);
  const vg = ctx.createRadialGradient(cssW / 2, cssH * 0.46, Math.min(cssW, cssH) * 0.2, cssW / 2, cssH * 0.5, Math.max(cssW, cssH) * 0.78);
  vg.addColorStop(0, 'rgba(255,255,255,.07)'); vg.addColorStop(0.55, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, cssW, cssH);
  // soft dot-grid pattern
  ctx.fillStyle = 'rgba(255,255,255,.055)';
  for (let py = 24; py < cssH; py += 34) for (let pxx = 24 + ((py / 34) % 2) * 17; pxx < cssW; pxx += 34) {
    ctx.beginPath(); ctx.arc(pxx, py, 1.4, 0, 7); ctx.fill();
  }
  // island plinth under the city (stepped diorama base)
  {
    const isl = [project(-1.6, -1.6), project(25.6, -1.6), project(25.6, 19.6), project(-1.6, 19.6)];
    const skirt = isl.map(p => ({ x: p.x, y: p.y + 18 }));
    const skirt2 = isl.map(p => ({ x: p.x, y: p.y + 6 }));
    polyPath(ctx, [isl[3], isl[2], skirt[2], skirt[3]]); ctx.fillStyle = '#3d5f4a'; ctx.fill();
    polyPath(ctx, [isl[1], isl[2], skirt[2], skirt[1]]); ctx.fillStyle = '#2f4c3b'; ctx.fill();
    polyPath(ctx, [isl[3], isl[2], skirt2[2], skirt2[3]]); ctx.fillStyle = '#58805f'; ctx.fill();
    polyPath(ctx, [isl[1], isl[2], skirt2[2], skirt2[1]]); ctx.fillStyle = '#476a51'; ctx.fill();
    polyFill(ctx, isl, '#7cae76');
    polyFill(ctx, isl, 'rgba(255,255,255,.06)');
    polyPath(ctx, isl); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // roads: grid-space bands (avenues gy=2,4,6 and gx=3,6,9 plus a perimeter ring), 0.38 tiles wide
  // so a 0.21-tile car on a +/-0.08 lane fits inside with margin at any zoom/fitScale.
  const RW = 0.19;
  const roadRect = (x0: number, y0: number, x1: number, y1: number, fill = '#434d5a') =>
    polyFill(ctx, [project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1)], fill);
  const roadRects = (fill: string, extra: number) => {
    [3, 6, 9, 12, 15].forEach(gy => roadRect(-0.25, gy - RW - extra, S.MAP_W + 0.25, gy + RW + extra, fill));
    [3, 6, 9, 12, 15, 18, 21].forEach(gx => roadRect(gx - RW - extra, -0.25, gx + RW + extra, S.MAP_H + 0.25, fill));
    roadRect(-0.25, -0.25 - extra, S.MAP_W + 0.25, RW + extra, fill);
    roadRect(-0.25, S.MAP_H - RW - extra, S.MAP_W + 0.25, S.MAP_H + 0.25 + extra, fill);
    roadRect(-0.25 - extra, -0.25, RW + extra, S.MAP_H + 0.25, fill);
    roadRect(S.MAP_W - RW - extra, -0.25, S.MAP_W + 0.25 + extra, S.MAP_H + 0.25, fill);
  };
  roadRects('#2b3542', 0.055); // dark curb / gutter edge
  roadRects('#434d5a', 0);     // asphalt
  const roadSegs: [number, number, number, number][] = [
    [0, 3, S.MAP_W, 3], [0, 6, S.MAP_W, 6], [0, 9, S.MAP_W, 9], [0, 12, S.MAP_W, 12], [0, 15, S.MAP_W, 15],
    [3, 0, 3, S.MAP_H], [6, 0, 6, S.MAP_H], [9, 0, 9, S.MAP_H], [12, 0, 12, S.MAP_H], [15, 0, 15, S.MAP_H], [18, 0, 18, S.MAP_H], [21, 0, 21, S.MAP_H],
  ];
  // centre dashes along roads
  ctx.strokeStyle = 'rgba(246,240,220,.55)'; ctx.lineWidth = 1.7;
  roadSegs.forEach(sg => {
    const len = Math.hypot(sg[2] - sg[0], sg[3] - sg[1]);
    for (let d = 0.15; d < len - 0.1; d += 0.5) {
      const t0 = d / len, t1 = (d + 0.24) / len;
      const a = project(sg[0] + (sg[2] - sg[0]) * t0, sg[1] + (sg[3] - sg[1]) * t0);
      const b = project(sg[0] + (sg[2] - sg[0]) * t1, sg[1] + (sg[3] - sg[1]) * t1);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  });
  // main avenue double yellow
  ctx.strokeStyle = 'rgba(248,196,60,.85)'; ctx.lineWidth = 1.9;
  [8.93, 9.07].forEach(gy => { const a = project(0, gy), b = project(S.MAP_W, gy); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); });

  // blocks
  const BLOCK_TINTS = ['rgba(255,255,255,.10)', 'rgba(120,90,40,.07)', 'rgba(40,100,60,.08)', 'rgba(70,110,160,.08)', 'rgba(0,0,0,.05)'];
  BLOCKS.forEach(b => {
    const poly = blockPoly(b);
    const cxT = Math.floor((b.x0 + b.x1 - 1) / 2), cyT = Math.floor((b.y0 + b.y1 - 1) / 2);
    polyFill(ctx, poly, districtColor(cxT, cyT));
    polyFill(ctx, poly, BLOCK_TINTS[Math.floor(hash01(b.idx * 13.7) * BLOCK_TINTS.length)]);
    polyPath(ctx, poly); ctx.strokeStyle = 'rgba(20,30,42,.35)'; ctx.lineWidth = 4.2; ctx.stroke(); // curb gutter
    ctx.save(); polyPath(ctx, poly); ctx.clip();
    const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(40,50,35,.07)';
      ctx.beginPath();
      ctx.ellipse(minX + hash01(b.idx * 100 + i * 7) * (maxX - minX), minY + hash01(b.idx * 50 + i * 13) * (maxY - minY), 16 + hash01(i * 3 + b.idx) * 36, 8 + hash01(i * 5 + b.idx) * 18, hash01(i + b.idx) * 3, 0, 7);
      ctx.fill();
    }
    if (S.trafficAt(cxT, cyT, G.currentCity) > 1.02) {
      ctx.strokeStyle = 'rgba(255,252,240,.32)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      const l = project(b.x0, (b.y0 + b.y1) / 2), r = project(b.x1, (b.y0 + b.y1) / 2), m = project((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.quadraticCurveTo(m.x, m.y - 14 + hash01(b.idx * 11) * 28, r.x, r.y); ctx.stroke();
    }
    ctx.restore();
    polyPath(ctx, poly); ctx.strokeStyle = '#e9eef3'; ctx.lineWidth = 2.2; ctx.stroke();  // concrete sidewalk rim
    polyPath(ctx, poly); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 0.8; ctx.stroke();
  });
  // faint internal plot seams + hedges
  ctx.lineWidth = 1;
  for (let y = 0; y < S.MAP_H; y++) for (let x = 0; x < S.MAP_W; x++) {
    const bHere = blockAt(x, y);
    if (x + 1 < S.MAP_W && blockAt(x + 1, y) === bHere) {
      const a = project(x + 1, y + 0.14), b2 = project(x + 1, y + 0.86);
      ctx.strokeStyle = 'rgba(60,50,30,.10)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      if (hash01(x * 31 + y * 57) < 0.16) {
        ctx.strokeStyle = 'rgba(58,110,48,.55)'; ctx.lineWidth = 3.5;
        const h1a = project(x + 1, y + 0.14), h1b = project(x + 1, y + 0.38), h2a = project(x + 1, y + 0.62), h2b = project(x + 1, y + 0.86);
        ctx.beginPath(); ctx.moveTo(h1a.x, h1a.y); ctx.lineTo(h1b.x, h1b.y); ctx.moveTo(h2a.x, h2a.y); ctx.lineTo(h2b.x, h2b.y); ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
    if (y + 1 < S.MAP_H && blockAt(x, y + 1) === bHere) {
      const a = project(x + 0.14, y + 1), b2 = project(x + 0.86, y + 1);
      ctx.strokeStyle = 'rgba(60,50,30,.10)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      if (hash01(x * 47 + y * 71) < 0.16) {
        ctx.strokeStyle = 'rgba(58,110,48,.55)'; ctx.lineWidth = 3.5;
        const h1a = project(x + 0.14, y + 1), h1b = project(x + 0.38, y + 1), h2a = project(x + 0.62, y + 1), h2b = project(x + 0.86, y + 1);
        ctx.beginPath(); ctx.moveTo(h1a.x, h1a.y); ctx.lineTo(h1b.x, h1b.y); ctx.moveTo(h2a.x, h2a.y); ctx.lineTo(h2b.x, h2b.y); ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
  }
  // crosswalks at main junctions
  [3, 9, 15, 21].forEach(gx => [3, 9, 15].forEach(gy => {
    for (let i = 0; i < 5; i++) polyFill(ctx, [project(gx - 0.34 + i * 0.16, gy - 0.2), project(gx - 0.22 + i * 0.16, gy - 0.2), project(gx - 0.22 + i * 0.16, gy + 0.2), project(gx - 0.34 + i * 0.16, gy + 0.2)], 'rgba(255,255,255,.5)');
    for (let i = 0; i < 5; i++) polyFill(ctx, [project(gx - 0.2, gy - 0.34 + i * 0.16), project(gx + 0.2, gy - 0.34 + i * 0.16), project(gx + 0.2, gy - 0.22 + i * 0.16), project(gx - 0.2, gy - 0.22 + i * 0.16)], 'rgba(255,255,255,.5)');
  }));
  // hover ground highlight (before buildings)
  if (G.hoverTile) {
    const { x, y } = G.hoverTile;
    const occ = facilityAt(x, y) || rivalFacilityAt(x, y) || isRivalTile(x, y);
    ctx.fillStyle = G.selectedBuildIdx !== null ? (occ ? 'rgba(230,57,70,.30)' : 'rgba(46,204,113,.28)') : 'rgba(255,255,255,.20)';
    polyFill(ctx, tileDiamond(x, y, 0.03), ctx.fillStyle as string);
  }
  const tone = seasonTone(G.game.day);
  const neutralMap = new Map<string, any>();
  (G.game.neutrals || []).forEach(n => { if ((n.cityId || 0) === G.currentCity) neutralMap.set(n.x + ',' + n.y, n); });
  const ownedSet = new Set((G.game.ownedLand || []).filter(o => (o.cityId || 0) === G.currentCity).map(o => o.x + ',' + o.y));
  const rivalFacMap = new Map<string, { rf: any; rival: any }>();
  G.game.rivals.forEach(r => (r.facilities || []).forEach(f => { if ((f.cityId || 0) === G.currentCity) rivalFacMap.set(f.x + ',' + f.y, { rf: f, rival: r }); }));
  // painter order: back tiles (small x+y) first
  for (let sidx = 0; sidx <= S.MAP_W + S.MAP_H - 2; sidx++) {
    for (let x = Math.max(0, sidx - (S.MAP_H - 1)); x <= Math.min(S.MAP_W - 1, sidx); x++) {
      const y = sidx - x;
      const f = facilityAt(x, y);
      const rfEntry = rivalFacMap.get(x + ',' + y);
      const neuEntry = neutralMap.get(x + ',' + y);
      if (G.currentCity === 1 && x === S.MAP_W - 1 && !f && !rfEntry) drawWater(x, y, now);
      if (!f && !rfEntry && !neuEntry && !isRivalTile(x, y)) {
        if (x >= S.MAP_W - 2 && hash01(x * 37 + y * 101) < 0.55 && !(G.currentCity === 1 && x === S.MAP_W - 1)) drawContainers(x, y);
        if (S.trafficAt(x, y, G.currentCity) > 1.12 && hash01(x * 91 + y * 57) < 0.22) drawParkingLot(x, y);
        if (x <= 3 && hash01(x * 91 + y * 57) < 0.5) {
          const p1 = project(x + 0.32, y + 0.36), p2 = project(x + 0.68, y + 0.62);
          drawTree(p1.x, p1.y + 4, 0.85, tone); drawTree(p2.x, p2.y + 4, 0.7, tone);
          if (hash01(x * 17 + y * 23) < 0.6) { const bp = project(x + 0.5, y + 0.8); circle(bp.x - 5, bp.y, 4.2, tone.dark); circle(bp.x + 4, bp.y + 1, 3.4, tone.light); }
        }
      }
      if (G.currentCity === 0 && !G.mineOnly) {
        const ri = RIVAL_TILES.findIndex(t => t.x === x && t.y === y);
        if (ri >= 0) drawRivalHQ(x, y, ri);
      }
      if (neuEntry && !f && !rfEntry) drawNeutralBuilding(ctx, neuEntry, now);
      if (ownedSet.has(x + ',' + y) && !f && !rfEntry && !neuEntry) {
        ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = 'rgba(255,210,63,.95)'; ctx.lineWidth = 2;
        polyPath(ctx, tileDiamond(x, y, 0.08)); ctx.stroke(); ctx.restore();
      }
      if (rfEntry && !G.mineOnly) drawRivalBuilding(ctx, rfEntry.rf, rfEntry.rival.color, rfEntry.rival.emoji, rfEntry.rival.name, now, { skipLabel: true });
      if (f) drawBuilding(ctx, f, now, { skipLabel: true });
    }
  }
  // hover outline + placement ghost (after buildings)
  if (G.hoverTile) {
    const { x, y } = G.hoverTile;
    const occ = facilityAt(x, y) || rivalFacilityAt(x, y) || isRivalTile(x, y);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    polyPath(ctx, tileDiamond(x, y, 0.02)); ctx.stroke();
    if (G.selectedBuildIdx !== null && !occ) {
      const opt = S.ALL_BUILD[G.selectedBuildIdx!];
      ctx.globalAlpha = 0.55;
      const ghostH = opt.kind === 'realestate' ? 42 : opt.kind === 'factory' ? 22 : opt.kind === 'media' ? 26 : 12;
      const gcol = KIND_COLOR[opt.kind] || '#888';
      isoBox(ctx, x + 0.18, y + 0.2, x + 0.86, y + 0.87, ghostH, { top: gcol, left: gcol, right: gcol });
      ctx.globalAlpha = 1;
      const gp = project(x + 0.5, y + 0.55);
      drawIcon(gp.x, gp.y - ghostH - 4, 13, opt.emoji || '🏗️', 19);
    }
    if (occ && G.selectedBuildIdx !== null) {
      const p1 = project(x + 0.2, y + 0.2), p2 = project(x + 0.8, y + 0.8), p3 = project(x + 0.8, y + 0.2), p4 = project(x + 0.2, y + 0.8);
      ctx.strokeStyle = 'rgba(200,30,45,.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.moveTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.stroke();
    }
  }
  // seasonal grade over the scene (pops drawn after stay crisp)
  {
    const mth = Math.floor(((G.game.day - 1) % 360) / 30);
    const tint = [11, 0, 1].includes(mth) ? 'rgba(150,180,215,.10)' : mth <= 4 ? 'rgba(140,220,150,.05)' : mth <= 7 ? 'rgba(255,210,110,.06)' : 'rgba(235,150,60,.08)';
    ctx.fillStyle = tint; ctx.fillRect(0, 0, cssW, cssH);
  }
  // labels pass: floating nameplates always on top (never hidden behind front buildings).
  // Player labels always draw; rival labels declutter (skipped when they would overlap).
  resetLabelRects();
  // 1) selected / hovered player building first, 2) other player buildings, 3) rival labels (declutter to fit)
  const selFac = G.game.facilities.find(v => v.id === G.selectedFacilityId && (v.cityId || 0) === G.currentCity);
  if (selFac) drawPlayerLabel(ctx, selFac, now);
  for (let sidx2 = 0; sidx2 <= S.MAP_W + S.MAP_H - 2; sidx2++) {
    for (let x = Math.max(0, sidx2 - (S.MAP_H - 1)); x <= Math.min(S.MAP_W - 1, sidx2); x++) {
      const y = sidx2 - x;
      const lf = facilityAt(x, y);
      if (lf && lf !== selFac) drawPlayerLabel(ctx, lf, now);
    }
  }
  if (!G.mineOnly) {
    for (let sidx2 = 0; sidx2 <= S.MAP_W + S.MAP_H - 2; sidx2++) {
      for (let x = Math.max(0, sidx2 - (S.MAP_H - 1)); x <= Math.min(S.MAP_W - 1, sidx2); x++) {
        const y = sidx2 - x;
        if (facilityAt(x, y)) continue;
        const re = rivalFacMap.get(x + ',' + y);
        if (re) drawRivalLabel(ctx, re.rf, re.rival.color, re.rival.name);
      }
    }
  }
  // sale popups as pills
  G.pops = G.pops.filter(p => now - p.born < 1300);
  G.pops.forEach(p => {
    const f = G.game.facilities.find(v => v.id === p.facilityId);
    if (!f || (f.cityId || 0) !== G.currentCity) return; // reproject per-frame: pops follow pan/zoom/city
    const age = (now - p.born) / 1300;
    const c = project(f.x + 0.5, f.y + 0.5);
    ctx.save();
    ctx.globalAlpha = 1 - age * age;
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const wdt = ctx.measureText(p.text).width + 18, yy = c.y - 18 - age * 36;
    ctx.fillStyle = 'rgba(11,94,47,.92)';
    roundRect(c.x - wdt / 2, yy - 11, wdt, 22, 11); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(p.text, c.x, yy + 1);
    ctx.restore();
  });
}

// ---------- Pointer interaction ----------
function canvasTile(ev: any): { x: number; y: number } | null {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) / rect.width * cssW;
  const py = (ev.clientY - rect.top) / rect.height * cssH;
  const g = unproject(px, py);
  const x = Math.floor(g.x), y = Math.floor(g.y);
  if (x < 0 || y < 0 || x >= S.MAP_W || y >= S.MAP_H) return null;
  return { x, y };
}
canvas.addEventListener('mousemove', (ev: any) => {
  const prev = G.hoverTile;
  G.hoverTile = canvasTile(ev);
  if (G.selectedBuildIdx !== null && (prev?.x !== G.hoverTile?.x || prev?.y !== G.hoverTile?.y)) renderSelected(); // live plot preview while placing
});
canvas.addEventListener('mouseleave', () => {
  G.hoverTile = null;
  if (G.selectedBuildIdx !== null) renderSelected();
});
canvas.addEventListener('contextmenu', (ev: any) => {
  ev.preventDefault();
  if (G.selectedBuildIdx !== null) cancelPlacing();
  else { G.selectedFacilityId = null; G.selectedTile = null; renderSelected(); }
});
canvas.addEventListener('click', (ev: any) => {
  if (suppressClick) { suppressClick = false; return; }
  const t = canvasTile(ev);
  if (!t) return;
  if (G.selectedBuildIdx !== null) { tryBuildAt(t.x, t.y); return; }
  const f = facilityAt(t.x, t.y);
  if (f) { G.selectedFacilityId = f.id; G.selectedTile = null; }
  else { G.selectedFacilityId = null; G.selectedTile = t; }
  renderSelected();
});

// ---------- Zoom (buttons + wheel-to-cursor) and drag-to-pan ----------
function syncZoomLabel(): void {
  const el = $('zoomLabel');
  if (el) el.textContent = Math.round(getZoom() * 100) + '%';
}
$('btnZoomIn').addEventListener('click', () => { userZoomed = true; setZoom(getZoom() * 1.25, cssW / 2, cssH / 2); syncZoomLabel(); });
$('btnZoomOut').addEventListener('click', () => { userZoomed = true; setZoom(getZoom() / 1.25, cssW / 2, cssH / 2); syncZoomLabel(); });
$('btnZoomReset').addEventListener('click', () => { userZoomed = false; resetCamera(); syncZoomLabel(); });
$('btnMineOnly').addEventListener('click', () => {
  G.mineOnly = !G.mineOnly;
  $('btnMineOnly').classList.toggle('active', G.mineOnly);
});
canvas.addEventListener('wheel', (ev: any) => {
  ev.preventDefault();
  if (ev.deltaY === 0) return;
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) / rect.width * cssW;
  const py = (ev.clientY - rect.top) / rect.height * cssH;
  userZoomed = true;
  setZoom(getZoom() * (ev.deltaY < 0 ? 1.12 : 1 / 1.12), px, py); // anchor: grid point under the pointer stays put
  syncZoomLabel();
}, { passive: false });
let dragStart: { x: number; y: number; panX: number; panY: number; moved: boolean } | null = null;
let suppressClick = false;
canvas.addEventListener('pointerdown', (ev: any) => {
  if (ev.pointerType !== 'mouse') return;
  suppressClick = false;
  try { canvas.setPointerCapture(ev.pointerId); } catch { /* synthetic pointers may not be capturable */ }
  const pan = getPan();
  dragStart = { x: ev.clientX, y: ev.clientY, panX: pan.x, panY: pan.y, moved: false };
});
canvas.addEventListener('pointermove', (ev: any) => {
  if (!dragStart) return;
  const rect = canvas.getBoundingClientRect();
  if (Math.hypot(ev.clientX - dragStart.x, ev.clientY - dragStart.y) > 5) dragStart.moved = true;
  if (dragStart.moved) {
    setPan(dragStart.panX + (ev.clientX - dragStart.x) / rect.width * cssW,
           dragStart.panY + (ev.clientY - dragStart.y) / rect.height * cssH);
    canvas.style.cursor = 'grabbing';
  }
});
const endDrag = () => {
  if (dragStart?.moved) { suppressClick = true; canvas.style.cursor = G.selectedBuildIdx !== null ? 'crosshair' : ''; }
  dragStart = null;
};
canvas.addEventListener('pointerup', endDrag);
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', () => { dragStart = null; });

function tryBuildAt(x: number, y: number): void {
  const opt = S.ALL_BUILD[G.selectedBuildIdx!];
  if (isRivalTile(x, y)) { toast('🚫 That plot holds a rival HQ. Pick an empty plot.', 'bad'); return; }
  const res = S.buildFacility(G.game, G.selectedBuildIdx!, x, y, G.currentCity);
  if (!res.ok) { toast('⚠️ ' + res.reason, 'bad'); return; }
  G.selectedFacilityId = res.facility!.id; G.selectedTile = null;
  toast((opt.emoji || '🏗️') + ' Built ' + opt.type + (opt.product ? ' · ' + S.P[opt.product].name : '') + ' for ' + fmt$(opt.cost) + ' at ' + S.districtAt(x, y, G.currentCity) + '.', 'good');
  if (G.game.cash < opt.cost) cancelPlacing();
  renderAll();
}
export function goToFacility(f: { x: number; y: number }): void {
  setZoom(4, cssW / 2, cssH / 2); // jump straight to 400% on the building
  const c = project(f.x + 0.5, f.y + 0.5);
  const pan = getPan();
  setPan(pan.x + (cssW / 2 - c.x), pan.y + (cssH / 2 - c.y));
  syncZoomLabel();
}

export function cancelPlacing(): void {
  G.selectedBuildIdx = null;
  $('placeHint').classList.add('hidden');
  canvas.style.cursor = 'pointer';
  renderBuild();
  renderSelected();
}