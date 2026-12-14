/* Isometric building rendering: one painter per facility, drawn in grid order by map.ts. */
import * as S from '../sim/index.js';
import type { Facility, RivalFacility, NeutralPlot } from '../sim/index.js';
import { G } from './app-state.js';
import { PROD_EMOJI, KIND_COLOR } from './format.js';
import { bindCtx, hash01, circle, drawTree, drawIcon, roundRect, seasonTone } from './primitives.js';
import { project, tileDiamond, polyFill, isoBox, faceQuad, facePoint, fitScale, getZoom } from './iso.js';

function FACTORY_ROOF_FOR(pid: string): string {
  return ({ flour: 'gable', bread: 'gable', cake: 'gable', cheese: 'gable', apparel: 'gable', lumber: 'saw', fabric: 'saw', steel: 'saw', tools: 'saw', circuit: 'saw', plastic: 'saw' } as Record<string, string>)[pid] || 'flat';
}
function buildingEmoji(f: Facility): string {
  const optEmoji = (S.ALL_BUILD.find(o => o.type === f.type && o.product === f.productId) || {}).emoji;
  return PROD_EMOJI[f.productId!] || optEmoji || (f.kind === 'support' ? '✨' : '🏢');
}

function faceWindows(ctx: any, face: any[], cols: number, rows: number, litSeed: number, litColor = '#ffe9a8'): void {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const lit = hash01(litSeed + i * 7 + j * 13) < 0.32;
    faceQuad(ctx, face, 0.08 + (i * 0.84) / cols, 0.08 + ((i + 0.72) * 0.84) / cols,
      0.14 + (j * 0.68) / rows, 0.14 + ((j + 0.62) * 0.68) / rows,
      lit ? (hash01(litSeed * 3 + i * 17 + j * 29) < 0.35 ? '#cfe8ff' : litColor) : 'rgba(50,70,95,.55)');
  }
}

/** Pitched (gable) roof sitting on an isoBox top face ([back, right, front, left] points). */
function pitchedRoof(ctx: any, top: any[], rh: number, slopeA: string, slopeB: string, gable: string): void {
  const [A, B, C, D] = top;
  const R1 = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 - rh };
  const R2 = { x: (D.x + C.x) / 2, y: (D.y + C.y) / 2 - rh };
  polyFill(ctx, [D, C, R2], gable); // front gable triangle
  polyFill(ctx, [A, D, R2, R1], slopeA);
  polyFill(ctx, [B, C, R2, R1], slopeB);
}
/** Industrial sawtooth (north-light) roof over an isoBox top: repeated sloped bays with glazed ridges. */
function sawtoothRoof(ctx: any, top: any[], teeth: number, rh: number, slope: string, glass: string): void {
  const [A, B, C, D] = top; // back, right, front, left
  for (let i = 0; i < teeth; i++) {
    const t0 = i / teeth, t1 = (i + 1) / teeth;
    const d0 = { x: D.x + (C.x - D.x) * t0, y: D.y + (C.y - D.y) * t0 };
    const d1 = { x: D.x + (C.x - D.x) * t1, y: D.y + (C.y - D.y) * t1 };
    const b0 = { x: A.x + (B.x - A.x) * t0, y: A.y + (B.y - A.y) * t0 - rh };
    const b1 = { x: A.x + (B.x - A.x) * t1, y: A.y + (B.y - A.y) * t1 - rh };
    polyFill(ctx, [d0, d1, b1, b0], slope);
    const g0 = { x: b0.x, y: b0.y + rh * 0.45 }, g1 = { x: b1.x, y: b1.y + rh * 0.45 };
    polyFill(ctx, [b0, b1, g1, g0], glass);
  }
}
/** Hip (pyramid) roof cap. */
function hipRoof(ctx: any, top: any[], rh: number, cL: string, cR: string, cBack: string, cFront: string): void {
  const [A, B, C, D] = top;
  const apex = { x: (A.x + C.x) / 2, y: (A.y + C.y) / 2 - rh };
  polyFill(ctx, [D, C, apex], cFront);
  polyFill(ctx, [A, D, apex], cL);
  polyFill(ctx, [B, C, apex], cR);
  polyFill(ctx, [A, B, apex], cBack);
}
/** Low flat-roof parapet lip (gives a rooftop deck / industrial box silhouette). */
function roofParapet(ctx: any, top: any[], rh: number, cL: string, cR: string): void {
  const up = (p: any) => ({ x: p.x, y: p.y - rh });
  polyFill(ctx, [top[3], top[2], up(top[2]), up(top[3])], cL);
  polyFill(ctx, [top[2], top[1], up(top[1]), up(top[2])], cR);
  polyFill(ctx, [up(top[0]), up(top[1]), up(top[2]), up(top[3])], 'rgba(255,255,255,.12)');
}
const FLAG_COLS = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'];
/** Festive bunting flags strung along the top edge of a facade. */
function bunting(ctx: any, e0: any, e1: any, rs: number, cols: string[] = FLAG_COLS): void {
  ctx.strokeStyle = 'rgba(60,50,40,.6)'; ctx.lineWidth = Math.max(1, 1.2 * rs);
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const px = e0.x + (e1.x - e0.x) * t, py = e0.y + (e1.y - e0.y) * t + Math.sin(t * Math.PI) * 5 * rs;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5;
    const px = e0.x + (e1.x - e0.x) * t, py = e0.y + (e1.y - e0.y) * t + Math.sin(t * Math.PI) * 5 * rs;
    const fw = 6 * rs;
    polyFill(ctx, [{ x: px - fw / 2, y: py }, { x: px + fw / 2, y: py }, { x: px, y: py + 6.5 * rs }], cols[i % cols.length]);
  }
}
/** Small satellite dish + blinking beacon on a roof point. */
function roofDish(ctx: any, tc: any, rs: number, now: number, seed: number): void {
  ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1.4, 2 * rs);
  ctx.beginPath(); ctx.moveTo(tc.x, tc.y); ctx.lineTo(tc.x, tc.y - 11 * rs); ctx.stroke();
  ctx.fillStyle = '#d7dee8';
  ctx.beginPath(); ctx.arc(tc.x + 5 * rs, tc.y - 11 * rs, 6 * rs, -0.4, 2.2); ctx.lineTo(tc.x + 5 * rs, tc.y - 11 * rs); ctx.closePath(); ctx.fill();
  circle(tc.x, tc.y - 12 * rs, 1.8 * rs, Math.sin(now / 400 + seed) > 0 ? '#ff4757' : '#ffb3ba');
}
/** Chimney with soft drifting smoke puffs (only while the building is producing). */
function smoker(ctx: any, gx: number, gy: number, h: number, active: boolean, now: number, seed: number, warm = '#eef2f6'): void {
  isoBox(ctx, gx, gy, gx + 0.12, gy + 0.14, h, { top: '#7c3a2d', left: '#b0604c', right: '#9c4a3a' });
  const chTop = project(gx + 0.06, gy + 0.07);
  if (active) {
    for (let i = 0; i < 3; i++) {
      const ph = ((now / 1500) + i / 3 + seed * 0.13) % 1;
      ctx.globalAlpha = 0.38 * (1 - ph);
      circle(chTop.x + ph * 12, chTop.y - h * fitScale() * getZoom() - ph * 20, 4 + ph * 7, [warm, '#dfe6ee', '#f6f8fa'][i % 3]);
    }
    ctx.globalAlpha = 1;
  }
}
/** Text/emoji drawn along a slanted iso face (facade signage). */
function faceText(ctx: any, face: any[], u: number, v: number, angle: number, text: string, size: number, color: string): void {
  const p = facePoint(face, u, v);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(angle);
  ctx.font = Math.round(size) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
/** Rooftop billboard sign on two posts, facing the viewer. */
function billboard(ctx: any, cx: number, cy: number, w: number, h: number, fill: string, emoji: string, rs: number): void {
  ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1.2, 2 * rs);
  ctx.beginPath(); ctx.moveTo(cx - w * 0.28, cy + h * 0.2); ctx.lineTo(cx - w * 0.28, cy + h * 0.2 + 9 * rs);
  ctx.moveTo(cx + w * 0.28, cy + h * 0.2); ctx.lineTo(cx + w * 0.28, cy + h * 0.2 + 9 * rs); ctx.stroke();
  ctx.fillStyle = fill;
  roundRect(cx - w / 2, cy - h / 2, w, h, 3 * rs); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, 1.4 * rs); ctx.stroke();
  ctx.font = Math.round(11 * rs) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  ctx.fillText(emoji, cx, cy + 1);
}

export function drawBuilding(ctx: any, f: Facility, now: number, opts?: { skipLabel?: boolean }): void {
  bindCtx(ctx);
  const { x, y } = f;
  const center = project(x + 0.5, y + 0.5);
  const frontVert = project(x + 1, y + 1);
  ctx.save();
  // slight per-site variation so buildings don't look stamped
  const bh = hash01(x * 41 + y * 67 + (f.productId ? f.productId.length * 7 : 3));
  ctx.translate(center.x, center.y); ctx.rotate((bh - 0.5) * 0.03);
  const bs = 0.94 + bh * 0.1; ctx.scale(bs, bs);
  ctx.translate(-center.x, -center.y);


  if (f.kind === 'primary') {
    const pid = f.productId!;
    const ground = pid === 'timber' ? '#527f3d' : (pid === 'iron' || pid === 'copper') ? '#9a8f82' : pid === 'crude' ? '#8d8577' : '#a9c46a';
    polyFill(ctx, tileDiamond(x, y, 0.07), ground);
    if (pid === 'timber') {
      [[0.3, 0.3], [0.62, 0.25], [0.45, 0.55], [0.72, 0.6], [0.28, 0.68]].forEach((o, i) => {
        const p = project(x + o[0], y + o[1]);
        drawTree(p.x, p.y + 4, 0.85 + hash01(x * 31 + i) * 0.3, seasonTone(G.game.day));
      });
    } else if (pid === 'iron' || pid === 'copper') {
      const top = project(x + 0.5, y + 0.5);
      const corners = tileDiamond(x, y, 0.18);
      const apex = { x: top.x, y: top.y - 17 };
      polyFill(ctx, [apex, corners[1], corners[2]], '#8d8276');
      polyFill(ctx, [apex, corners[2], corners[3]], '#776c5f');
      polyFill(ctx, [apex, corners[3], corners[0]], '#94887a');
      polyFill(ctx, [apex, corners[0], corners[1]], '#9d9182');
      const mouth = project(x + 0.5, y + 0.97);
      ctx.fillStyle = '#241f1b'; roundRect(mouth.x - 8, mouth.y - 11, 16, 11, 4); ctx.fill();
      const oreCol = pid === 'copper' ? '#e08a3c' : '#b06a4a';
      for (let i = 0; i < 7; i++) {
        const p = project(x + 0.15 + hash01(x * 7 + i * 3 + y) * 0.7, y + 0.2 + hash01(i * 13 + y * 3) * 0.65);
        circle(p.x, p.y, 2.2, oreCol);
      }
    } else if (pid === 'crude') {
      ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(center.x - 17, center.y + 12); ctx.lineTo(center.x, center.y - 13); ctx.lineTo(center.x + 17, center.y + 12);
      ctx.stroke();
      ctx.save();
      ctx.translate(center.x, center.y - 13); ctx.rotate(Math.sin(now / 900 + x) * 0.1);
      ctx.fillStyle = '#2f2a24'; ctx.fillRect(-19, -3, 42, 6);
      ctx.fillRect(17, 0, 3, 17);
      ctx.restore();
      ctx.fillStyle = '#6e6255'; roundRect(center.x - 20, center.y + 11, 40, 6, 2); ctx.fill();
    } else {
      const rowCols = pid === 'wheat' ? ['#cfa14a', '#bd8f35'] : pid === 'cotton' ? ['#7fae4e', '#6f9d43'] : ['#86bf5e', '#76ad50'];
      for (let i = 0; i < 5; i++) {
        const g0 = y + 0.16 + i * 0.16, g1 = g0 + 0.075;
        polyFill(ctx, [project(x + 0.1, g0), project(x + 0.9, g0), project(x + 0.9, g1), project(x + 0.1, g1)], rowCols[i % 2]);
      }
      if (pid === 'cotton') for (let i = 0; i < 9; i++) {
        const p = project(x + 0.16 + hash01(i * 7 + x) * 0.68, y + 0.2 + hash01(i * 11 + y) * 0.6);
        circle(p.x, p.y, 2.3, '#ffffff');
      }
      if (pid === 'milk') [[0.32, 0.55], [0.68, 0.4]].forEach(o => {
        const p = project(x + o[0], y + o[1]);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(p.x, p.y, 8, 4.5, 0, 0, 7); ctx.fill();
        circle(p.x - 2, p.y, 2.4, '#333333');
      });
      isoBox(ctx, x + 0.13, y + 0.1, x + 0.4, y + 0.32, 10, { top: '#8a3a2b', left: '#c0503c', right: '#a84334' });
    }
  } else if (f.kind === 'factory') {
    // Distinct factory designs per product: signature palette + a characteristic side prop.
    type FRoof = 'gable' | 'saw' | 'flat';
    const FACTORY_STYLES: Record<string, { pal: [string, string, string]; prop: string; roof: FRoof }> = {
      flour: { pal: ['#d9b96a', '#bfa04e', '#9a7f3d'], prop: 'silo', roof: 'gable' },
      bread: { pal: ['#e0a05a', '#c47f3d', '#9a6230'], prop: 'awning', roof: 'gable' },
      cake: { pal: ['#e8a7c3', '#d17ba2', '#b25a84'], prop: 'bunting', roof: 'gable' },
      cheese: { pal: ['#eef2f6', '#d7e2ee', '#aebfd2'], prop: 'churn', roof: 'gable' },
      lumber: { pal: ['#b08968', '#8f6b4a', '#6f5138'], prop: 'logs', roof: 'saw' },
      furniture: { pal: ['#c98a5a', '#a96f42', '#85603c'], prop: 'showroom', roof: 'flat' },
      fabric: { pal: ['#7fb5b0', '#5d9691', '#4a7a76'], prop: 'bolts', roof: 'saw' },
      apparel: { pal: ['#b39ddb', '#9578c9', '#7760ad'], prop: 'awning', roof: 'gable' },
      steel: { pal: ['#8a8f98', '#6d727b', '#4f545e'], prop: 'furnace', roof: 'saw' },
      tools: { pal: ['#9aa5ad', '#7d8894', '#626d78'], prop: 'anvil', roof: 'saw' },
      plastic: { pal: ['#9fd3d9', '#74b6c2', '#58949f'], prop: 'tanks', roof: 'saw' },
      circuit: { pal: ['#7fa6d9', '#5d87bd', '#476c99'], prop: 'dish', roof: 'saw' },
      electronics: { pal: ['#a8b6e8', '#8798cf', '#6a7cb3'], prop: 'dish', roof: 'flat' },
      toys: { pal: ['#f2a65a', '#e8873a', '#c96a28'], prop: 'bunting', roof: 'flat' },
      autos: { pal: ['#5d6d7e', '#46586a', '#37485a'], prop: 'showroom', roof: 'flat' },
    };
    const rsF = fitScale() * getZoom();
    const style = FACTORY_STYLES[f.productId || ''] || { pal: ['#e89b4a', '#c07a30', '#9a6a3d'] as [string, string, string], prop: 'none', roof: 'flat' as FRoof };
    const pal = style.pal;
    const bodyH = 19 + f.up.capacity * 2 + (style.roof === 'saw' ? 3 : 0);
    const box = isoBox(ctx, x + 0.16, y + 0.2, x + 0.86, y + 0.86, bodyH, { top: shadeHex(pal[0], 1.22), left: pal[0], right: pal[1] });
    const tc = box.topCenter;
    if (style.roof === 'gable') {
      pitchedRoof(ctx, box.top, 7 * rsF, shadeHex(pal[0], 1.12), shadeHex(pal[1], 1.05), pal[1]);
      polyFill(ctx, [box.top[0], box.top[1], box.top[2], box.top[3]].map(p => ({ x: tc.x + (p.x - tc.x) * 0.5, y: tc.y + (p.y - tc.y) * 0.5 - 4 * rsF })), 'rgba(255,255,255,.10)');
    } else if (style.roof === 'saw') {
      sawtoothRoof(ctx, box.top, 4, 8 * rsF, shadeHex(pal[0], 1.12), '#bfe0f0');
    } else {
      // flat roof + parapet lip + inset rooftop deck
      roofParapet(ctx, box.top, 3.5 * rsF, shadeHex(pal[1], 0.9), shadeHex(pal[1], 0.7));
      polyFill(ctx, box.top.map(p => ({ x: tc.x + (p.x - tc.x) * 0.6, y: tc.y + (p.y - tc.y) * 0.6 - 1.5 * rsF })), 'rgba(255,255,255,.22)');
    }
    // chimney at the back corner + smoke while producing
    const chX = 0.2, chY = 0.14;
    smoker(ctx, chX, chY, 34, f.lastProduced > 0, now, x);
    if (style.prop === 'furnace') smoker(ctx, chX + 0.56, chY, 27, f.lastProduced > 0, now, x + 3);
    if (style.prop === 'tanks' || style.prop === 'dish') { // utility masts/vents for tech & chemical plants
      const vp = project(x + 0.72, y + 0.76);
      ctx.fillStyle = '#d7dee8'; roundRect(vp.x - 7 * rsF, vp.y - 6 * rsF, 14 * rsF, 6 * rsF, 1.5 * rsF); ctx.fill();
    }
    faceWindows(ctx, box.leftFace, 3, 1, x * 17 + y * 7, style.prop === 'furnace' ? '#ffb35c' : '#ffe9a8');
    faceWindows(ctx, box.rightFace, 3, 1, x * 29 + y * 11, style.prop === 'furnace' ? '#ffb35c' : '#ffe9a8');
    faceQuad(ctx, box.leftFace, 0.4, 0.6, 0, 0.42, '#5d4a33'); // door
    faceQuad(ctx, box.leftFace, 0.06, 0.94, 0.82, 0.97, pal[1]); // facade sign band
    faceText(ctx, box.leftFace, 0.5, 0.895, 0.46365, buildingEmoji(f), 10 * rsF, '#ffffff');
    // characteristic side prop per product
    switch (style.prop) {
      case 'silo':
        isoBox(ctx, x + 0.78, y + 0.3, x + 0.95, y + 0.5, 27, { top: '#e8edf2', left: '#c3cedd', right: '#9fb0c4' });
        break;
      case 'churn':
        isoBox(ctx, x + 0.03, y + 0.62, x + 0.15, y + 0.8, 9, { top: '#dbeafe', left: '#f4f6fa', right: '#b9c9dc' });
        isoBox(ctx, x + 0.16, y + 0.72, x + 0.26, y + 0.88, 7, { top: '#dbeafe', left: '#f4f6fa', right: '#b9c9dc' });
        break;
      case 'logs':
        for (let i = 0; i < 3; i++) {
          const p = project(x + 0.22, y + 0.88 + i * 0.09);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(0.46365);
          ctx.fillStyle = '#8a5a33'; roundRect(-11 * rsF, -3 * rsF, 22 * rsF, 6 * rsF, 3 * rsF); ctx.fill();
          ctx.fillStyle = '#d9b380'; ctx.beginPath(); ctx.arc(-9 * rsF, 0, 2.6 * rsF, 0, 7); ctx.fill();
          ctx.restore();
        }
        break;
      case 'furnace':
        if (f.lastProduced > 0) {
          const chTop = project(x + 0.26, y + 0.21);
          for (let i = 0; i < 4; i++) {
            const fl = hash01(x * 13 + i * 7 + Math.floor(now / 130));
            ctx.globalAlpha = 0.5 + fl * 0.5;
            circle(chTop.x + (hash01(i * 31 + x) - 0.5) * 8 * rsF, chTop.y - 36 * rsF - fl * 8 * rsF, (1.2 + fl * 1.4) * rsF, '#ffb35c');
          }
          ctx.globalAlpha = 1;
        }
        break;
      case 'tanks':
        isoBox(ctx, x + 0.6, y + 0.08, x + 0.79, y + 0.29, 15, { top: '#d7e6ee', left: '#aebfd2', right: '#8aa2ba' });
        isoBox(ctx, x + 0.79, y + 0.2, x + 0.96, y + 0.4, 12, { top: '#d7e6ee', left: '#aebfd2', right: '#8aa2ba' });
        break;
      case 'dish': {
        ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1.4, 2 * rsF);
        ctx.beginPath(); ctx.moveTo(tc.x, tc.y); ctx.lineTo(tc.x, tc.y - 11 * rsF); ctx.stroke();
        ctx.fillStyle = '#d7dee8';
        ctx.beginPath(); ctx.arc(tc.x + 5 * rsF, tc.y - 11 * rsF, 6 * rsF, -0.4, 2.2); ctx.lineTo(tc.x + 5 * rsF, tc.y - 11 * rsF); ctx.closePath(); ctx.fill();
        circle(tc.x, tc.y - 12 * rsF, 1.8 * rsF, Math.sin(now / 400 + x) > 0 ? '#ff4757' : '#ffb3ba');
        break;
      }
      case 'bunting': {
        const e0 = box.top[3], e1 = box.top[2];
        const flagCols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'];
        ctx.strokeStyle = 'rgba(60,50,40,.6)'; ctx.lineWidth = Math.max(1, 1.2 * rsF);
        ctx.beginPath();
        for (let i = 0; i <= 5; i++) {
          const t = i / 5;
          const px = e0.x + (e1.x - e0.x) * t, py = e0.y + (e1.y - e0.y) * t + Math.sin(t * Math.PI) * 5 * rsF;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        for (let i = 0; i < 5; i++) {
          const t = (i + 0.5) / 5;
          const px = e0.x + (e1.x - e0.x) * t, py = e0.y + (e1.y - e0.y) * t + Math.sin(t * Math.PI) * 5 * rsF;
          const fw = 6 * rsF;
          polyFill(ctx, [{ x: px - fw / 2, y: py }, { x: px + fw / 2, y: py }, { x: px, y: py + 6 * rsF }], flagCols[i % flagCols.length]);
        }
        break;
      }
      case 'awning': {
        const awnCol = f.productId === 'apparel' ? '#7b5ea7' : '#d64545';
        for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, 0.3 + i * 0.07, 0.3 + (i + 1) * 0.07, 0.52, 0.72, i % 2 ? '#ffffff' : awnCol);
        break;
      }
      case 'bolts':
        isoBox(ctx, x + 0.03, y + 0.58, x + 0.2, y + 0.74, 5, { top: '#5d9691', left: '#7fb5b0', right: '#4a7a76' });
        isoBox(ctx, x + 0.05, y + 0.6, x + 0.21, y + 0.75, 9, { top: '#a8d8d2', left: '#7fb5b0', right: '#5d9691' });
        isoBox(ctx, x + 0.07, y + 0.62, x + 0.22, y + 0.76, 13, { top: '#d3ece8', left: '#7fb5b0', right: '#5d9691' });
        break;
      case 'anvil':
        isoBox(ctx, x + 0.04, y + 0.66, x + 0.2, y + 0.82, 6, { top: '#3d4756', left: '#2e3742', right: '#232b34' });
        isoBox(ctx, x + 0.07, y + 0.69, x + 0.24, y + 0.8, 10, { top: '#4a5768', left: '#3d4756', right: '#2e3742' });
        break;
      case 'showroom':
        faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.08, 0.55, '#cfe8ff');
        faceQuad(ctx, box.rightFace, 0.08, 0.92, 0.08, 0.55, '#a8c8e8');
        billboard(ctx, tc.x, tc.y - 13 * rsF, 30 * rsF, 13 * rsF, pal[1], buildingEmoji(f), rsF);
        break;
    }
  } else if (f.kind === 'store') {
    const rsS = fitScale() * getZoom();
    const pid = f.productId || '';
    const isShowroom = f.type === 'Showroom';
    type StoreStyle = { base: string; accent: string; h: number; roof: 'gable' | 'steep' | 'mansard' | 'parapet' | 'flat'; awning: 'stripe' | 'scallop' | 'arch' | 'none' };
    const STORE_STYLES: Record<string, StoreStyle> = {
      bread: { base: '#e6b56b', accent: '#c0392b', h: 13, roof: 'gable', awning: 'stripe' },
      cheese: { base: '#c9a978', accent: '#2f7d4f', h: 13, roof: 'steep', awning: 'none' },
      cake: { base: '#f4b8d2', accent: '#d81b60', h: 14, roof: 'mansard', awning: 'scallop' },
      furniture: { base: '#b07a45', accent: '#7a4a28', h: 12, roof: 'parapet', awning: 'none' },
      apparel: { base: '#9b72cf', accent: '#5b2c8c', h: 14, roof: 'gable', awning: 'arch' },
      electronics: { base: '#7fb0e0', accent: '#1a5fb4', h: 14, roof: 'flat', awning: 'none' },
      toys: { base: '#f2a65a', accent: '#e63946', h: 13, roof: 'parapet', awning: 'none' },
    };
    const st: StoreStyle = isShowroom
      ? { base: '#bfd4e6', accent: '#374151', h: 18, roof: 'flat', awning: 'none' }
      : (STORE_STYLES[pid] || STORE_STYLES.bread);
    // local roof helpers: a low mansard cap and a flat-roof parapet
    const capRoof = (top: any[], rh: number, inset: number, cTop: string, cL: string, cR: string) => {
      const tc = { x: (top[0].x + top[2].x) / 2, y: (top[0].y + top[2].y) / 2 };
      const cap = top.map(p => ({ x: tc.x + (p.x - tc.x) * inset, y: tc.y + (p.y - tc.y) * inset - rh }));
      polyFill(ctx, [top[3], top[2], cap[2], cap[3]], cL);
      polyFill(ctx, [top[2], top[1], cap[1], cap[2]], cR);
      polyFill(ctx, cap, cTop);
    };
    const parapet = (top: any[], rh: number, col: string) => {
      const up = (p: any) => ({ x: p.x, y: p.y - rh });
      polyFill(ctx, [top[3], top[2], up(top[2]), up(top[3])], shadeHex(col, 0.82));
      polyFill(ctx, [top[2], top[1], up(top[1]), up(top[2])], shadeHex(col, 0.66));
    };
    const box = isoBox(ctx, x + 0.14, y + 0.18, x + 0.87, y + 0.87, st.h, { top: shadeHex(st.base, 1.14), left: st.base, right: shadeHex(st.base, 0.76) });
    if (st.roof === 'gable') pitchedRoof(ctx, box.top, 6 * rsS, shadeHex(st.accent, 1.08), shadeHex(st.accent, 0.82), '#f4f0e6');
    else if (st.roof === 'steep') pitchedRoof(ctx, box.top, 11 * rsS, '#8a5a33', '#5f3a20', '#d9c7a3');
    else if (st.roof === 'mansard') capRoof(box.top, 8 * rsS, 0.5, '#f9dbe9', '#e79cbe', '#d97ba6');
    else if (st.roof === 'parapet') parapet(box.top, 4 * rsS, st.accent);
    // signature sign band along the top of the right face
    faceQuad(ctx, box.rightFace, 0.04, 0.96, 0.8, 1.0, st.accent);
    faceText(ctx, box.rightFace, 0.5, 0.9, -0.46365, buildingEmoji(f), 9 * rsS, '#ffffff');
    if (isShowroom) {
      // floor-to-ceiling glass on both visible faces + car silhouette inside
      faceQuad(ctx, box.leftFace, 0.06, 0.94, 0.05, 0.72, '#bfe3ff');
      faceQuad(ctx, box.rightFace, 0.06, 0.6, 0.05, 0.68, '#d7ecff');
      faceQuad(ctx, box.rightFace, 0.66, 0.94, 0.04, 0.5, '#7a4a33');
      const cw = facePoint(box.leftFace, 0.5, 0.34);
      ctx.save(); ctx.translate(cw.x, cw.y); ctx.rotate(0.46365);
      ctx.fillStyle = '#374151'; roundRect(-15 * rsS, -2 * rsS, 30 * rsS, 8 * rsS, 3 * rsS); ctx.fill();
      ctx.fillStyle = '#63788c'; roundRect(-9 * rsS, -8 * rsS, 17 * rsS, 7 * rsS, 3 * rsS); ctx.fill();
      circle(-9 * rsS, 6 * rsS, 2.6 * rsS, '#1f2937'); circle(9 * rsS, 6 * rsS, 2.6 * rsS, '#1f2937');
      ctx.restore();
      billboard(ctx, box.topCenter.x, box.topCenter.y - 12 * rsS, 32 * rsS, 13 * rsS, st.accent, '🚗', rsS);
      ctx.font = Math.round(17 * rsS) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🚗', box.topCenter.x, box.topCenter.y + 1); // car logo on the roof
    } else {
      // display window on the left face with the product disc inside
      faceQuad(ctx, box.leftFace, 0.1, 0.9, 0.06, 0.58, '#bfe3ff');
      if (st.awning === 'stripe') {
        for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, i / 6, (i + 1) / 6, 0.56, 0.76, i % 2 ? '#ffffff' : st.accent);
      } else if (st.awning === 'scallop') {
        faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.56, 0.66, st.accent);
        const aw = facePoint(box.leftFace, 0.5, 0.56);
        ctx.save(); ctx.translate(aw.x, aw.y); ctx.rotate(0.46365);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? '#ffffff' : st.accent;
          ctx.beginPath(); ctx.arc((i - 2.5) * 6 * rsS, 0, 3 * rsS, 0, Math.PI); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      } else if (st.awning === 'arch') {
        faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.56, 0.64, '#e6c15a');
        const aw = facePoint(box.leftFace, 0.5, 0.56);
        ctx.fillStyle = st.accent; ctx.beginPath(); ctx.ellipse(aw.x, aw.y, 26 * rsS, 7 * rsS, 0.46365, Math.PI, 0); ctx.closePath(); ctx.fill();
      }
      faceQuad(ctx, box.rightFace, 0.62, 0.92, 0.04, 0.5, '#7a4a33'); // side door
    }
    // distinctive display / signage props per store
    switch (isShowroom ? 'autos' : pid) {
      case 'bread': {
        const bp = facePoint(box.rightFace, 0.16, 0.99);
        ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = Math.max(1, 1.4 * rsS);
        ctx.beginPath(); ctx.moveTo(bp.x, bp.y); ctx.lineTo(bp.x + 10 * rsS, bp.y - 6 * rsS); ctx.stroke();
        ctx.fillStyle = '#8a4a2b'; roundRect(bp.x + 2 * rsS, bp.y - 17 * rsS, 19 * rsS, 12 * rsS, 2 * rsS); ctx.fill();
        ctx.font = Math.round(10 * rsS) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
        ctx.fillText('🍞', bp.x + 11.5 * rsS, bp.y - 11 * rsS);
        const cp = project(x + 0.2, y + 0.94);
        isoBox(ctx, x + 0.08, y + 0.9, x + 0.32, y + 0.99, 5 * rsS, { top: '#c89a5b', left: '#9c6b3a', right: '#7d522b' });
        ctx.fillStyle = '#f0d6a0';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(cp.x + (i - 1) * 7 * rsS, cp.y - 6 * rsS, 4 * rsS, 2.4 * rsS, 0, 0, 7); ctx.fill(); }
        break;
      }
      case 'cheese': {
        const cp = project(x + 0.22, y + 0.93);
        ctx.fillStyle = '#8a5a33'; roundRect(cp.x - 16 * rsS, cp.y - 3 * rsS, 32 * rsS, 5 * rsS, 2 * rsS); ctx.fill();
        for (let i = 0; i < 3; i++) {
          const wx = cp.x + (i - 1) * 10 * rsS;
          ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.ellipse(wx, cp.y - 8 * rsS, 6 * rsS, 3 * rsS, 0, 0, 7); ctx.fill();
          circle(wx - 1.5 * rsS, cp.y - 8 * rsS, 1.1 * rsS, '#c9a227');
        }
        break;
      }
      case 'cake': {
        const dp = project(x + 0.22, y + 0.92);
        ctx.fillStyle = '#fff0f5'; ctx.beginPath(); ctx.ellipse(dp.x, dp.y, 11 * rsS, 3 * rsS, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#c94f7c'; roundRect(dp.x - 6 * rsS, dp.y - 10 * rsS, 12 * rsS, 8 * rsS, 1.5 * rsS); ctx.fill();
        ctx.fillStyle = '#fff5fa'; ctx.fillRect(dp.x - 0.7 * rsS, dp.y - 15 * rsS, 1.4 * rsS, 5 * rsS);
        ctx.fillStyle = 'rgba(205,235,255,.5)'; ctx.beginPath(); ctx.arc(dp.x, dp.y, 12 * rsS, Math.PI, 0); ctx.closePath(); ctx.fill();
        break;
      }
      case 'furniture': {
        const sw = facePoint(box.leftFace, 0.5, 0.32);
        ctx.save(); ctx.translate(sw.x, sw.y); ctx.rotate(0.46365);
        ctx.fillStyle = '#6b4426'; roundRect(-14 * rsS, -3 * rsS, 28 * rsS, 9 * rsS, 2 * rsS); ctx.fill();
        ctx.fillStyle = '#8a5a33'; roundRect(-14 * rsS, -9 * rsS, 28 * rsS, 7 * rsS, 2 * rsS); ctx.fill();
        ctx.restore();
        billboard(ctx, box.topCenter.x, box.topCenter.y - 11 * rsS, 30 * rsS, 12 * rsS, st.accent, '🛋️', rsS);
        break;
      }
      case 'apparel': {
        faceQuad(ctx, box.rightFace, 0.04, 0.96, 0.77, 0.8, '#e6c15a'); // gilt trim under the sign band
        const m = facePoint(box.leftFace, 0.5, 0.34);
        ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(0.46365);
        for (const dx of [-8, 8]) {
          circle(dx * rsS, -6 * rsS, 2 * rsS, '#f0d9c0');
          polyFill(ctx, [{ x: (dx - 3) * rsS, y: -3 * rsS }, { x: (dx + 3) * rsS, y: -3 * rsS }, { x: (dx + 5) * rsS, y: 7 * rsS }, { x: (dx - 5) * rsS, y: 7 * rsS }], '#5b2c8c');
        }
        ctx.restore();
        break;
      }
      case 'electronics': {
        const tc = box.topCenter;
        ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1, 1.6 * rsS);
        ctx.beginPath(); ctx.moveTo(tc.x, tc.y); ctx.lineTo(tc.x, tc.y - 13 * rsS); ctx.stroke();
        ctx.fillStyle = '#dbe3ec'; ctx.beginPath(); ctx.arc(tc.x + 5 * rsS, tc.y - 13 * rsS, 6 * rsS, -0.5, 2.3); ctx.lineTo(tc.x + 5 * rsS, tc.y - 13 * rsS); ctx.closePath(); ctx.fill();
        circle(tc.x, tc.y - 14 * rsS, 1.8 * rsS, Math.sin(now / 400 + x) > 0 ? '#ff4757' : '#ffb3ba');
        break;
      }
      case 'toys': {
        const e0 = box.top[3], e1 = box.top[2];
        const flagCols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'];
        ctx.strokeStyle = 'rgba(60,50,40,.6)'; ctx.lineWidth = Math.max(1, 1.2 * rsS);
        ctx.beginPath();
        for (let i = 0; i <= 5; i++) {
          const t = i / 5;
          const px = e0.x + (e1.x - e0.x) * t, py = e0.y + (e1.y - e0.y) * t + Math.sin(t * Math.PI) * 5 * rsS;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        for (let i = 0; i < 5; i++) {
          const t = (i + 0.5) / 5;
          const px = e0.x + (e1.x - e0.x) * t, py = e0.y + (e1.y - e0.y) * t + Math.sin(t * Math.PI) * 5 * rsS;
          polyFill(ctx, [{ x: px - 3 * rsS, y: py }, { x: px + 3 * rsS, y: py }, { x: px, y: py + 7 * rsS }], flagCols[i]);
        }
        const bp = project(x + 0.16, y + 0.94);
        ctx.fillStyle = '#e63946'; roundRect(bp.x - 10 * rsS, bp.y - 8 * rsS, 8 * rsS, 8 * rsS, 1 * rsS); ctx.fill();
        ctx.fillStyle = '#ffd166'; roundRect(bp.x - 1 * rsS, bp.y - 8 * rsS, 8 * rsS, 8 * rsS, 1 * rsS); ctx.fill();
        ctx.fillStyle = '#2a9d8f'; roundRect(bp.x - 5.5 * rsS, bp.y - 16 * rsS, 8 * rsS, 8 * rsS, 1 * rsS); ctx.fill();
        const bx = bp.x + 13 * rsS, by = bp.y - 24 * rsS;
        ctx.strokeStyle = '#9aa5ad'; ctx.lineWidth = Math.max(1, 0.9 * rsS);
        ctx.beginPath(); ctx.moveTo(bx, by + 5 * rsS); ctx.lineTo(bp.x + 5 * rsS, bp.y); ctx.stroke();
        circle(bx, by, 5 * rsS, '#ef476f');
        break;
      }
    }
  } else if (f.kind === 'media') {
    const rsM = fitScale() * getZoom();
    if (f.type === 'Newspaper') {
      const box = isoBox(ctx, x + 0.16, y + 0.24, x + 0.86, y + 0.86, 15, { top: '#8a7f68', left: '#efe8da', right: '#c9c0ab' });
      pitchedRoof(ctx, box.top, 6 * rsM, '#a3937a', '#8a7f68', '#efe8da');
      // roof skylight + press chimney pipe
      isoBox(ctx, x + 0.56, y + 0.3, x + 0.74, y + 0.46, 22, { top: '#d7dee8', left: '#b8c6d6', right: '#93a4b8' });
      smoker(ctx, 0.22, 0.2, 27, true, now, x, '#eef2f6');
      // facade sign band + paper rolls out front
      faceQuad(ctx, box.leftFace, 0.06, 0.94, 0.8, 0.95, '#6d6350');
      faceText(ctx, box.leftFace, 0.5, 0.875, 0.46365, '📰', 10 * rsM, '#ffffff');
      faceWindows(ctx, box.leftFace, 3, 1, x * 7 + y);
      faceWindows(ctx, box.rightFace, 3, 1, x * 11 + y);
      for (let i = 0; i < 2; i++) {
        const rp = project(x + 0.12, y + 0.86 + i * 0.1);
        ctx.save(); ctx.translate(rp.x, rp.y); ctx.rotate(0.46365);
        ctx.fillStyle = '#f4f4ef'; roundRect(-10 * rsM, -4 * rsM, 20 * rsM, 8 * rsM, 4 * rsM); ctx.fill();
        ctx.strokeStyle = '#b9b19d'; ctx.lineWidth = Math.max(0.8, 1 * rsM); ctx.beginPath(); ctx.arc(-7 * rsM, 0, 2.4 * rsM, 0, 7); ctx.stroke();
        ctx.restore();
      }
    } else {
      // radio / TV studio
      const isTV = f.type === 'TV Station';
      const base = isoBox(ctx, x + 0.2, y + 0.42, x + 0.8, y + 0.86, isTV ? 11 : 9, { top: isTV ? '#6b4a8c' : '#8a3a5c', left: isTV ? '#b99be0' : '#e56399', right: isTV ? '#8a6ab3' : '#c14b7e' });
      // studio screen (TV) or speaker grille (radio) on the left face
      if (isTV) faceQuad(ctx, base.leftFace, 0.14, 0.7, 0.2, 0.78, '#cfe8ff');
      else for (let i = 0; i < 4; i++) faceQuad(ctx, base.leftFace, 0.16, 0.76, 0.2 + i * 0.14, 0.3 + i * 0.14, 'rgba(30,20,35,.35)');
      faceQuad(ctx, base.rightFace, 0.62, 0.9, 0.04, 0.5, '#5a3a52');
      billboard(ctx, base.topCenter.x, base.topCenter.y - 8 * rsM, 30 * rsM, 12 * rsM, isTV ? '#6b4a8c' : '#8a3a5c', buildingEmoji(f), rsM);
      const footL = project(x + 0.26, y + 0.82), footR = project(x + 0.74, y + 0.82);
      const apex = project(x + 0.5, y + 0.3);
      const topY = apex.y - (isTV ? 46 : 34) * rsM;
      ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1.4, 2.4 * rsM); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(footL.x, footL.y); ctx.lineTo(apex.x, topY);
      ctx.moveTo(footR.x, footR.y); ctx.lineTo(apex.x, topY);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 1.5 * rsM);
      for (let i = 1; i < 5; i++) {
        const t = i / 5;
        const lx = footL.x + (apex.x - footL.x) * t, rx = footR.x + (apex.x - footR.x) * t;
        const yy = footL.y + (topY - footL.y) * t;
        ctx.beginPath(); ctx.moveTo(lx, yy); ctx.lineTo(rx, yy); ctx.stroke();
      }
      if (isTV) {
        ctx.fillStyle = '#d7dee8';
        ctx.beginPath(); ctx.arc(apex.x + 10 * rsM, topY + 18 * rsM, 7.5 * rsM, -0.4, 2.2); ctx.lineTo(apex.x + 10 * rsM, topY + 18 * rsM); ctx.closePath(); ctx.fill();
      } else { // red/white striped radio mast
        const baseCx = (footL.x + footR.x) / 2;
        ctx.lineWidth = Math.max(1.5, 3 * rsM); ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const t0 = i / 6, t1 = (i + 1) / 6;
          ctx.strokeStyle = i % 2 ? '#e63946' : '#f4f6fa';
          ctx.beginPath();
          ctx.moveTo(apex.x + (baseCx - apex.x) * t0, topY + (footL.y - topY) * t0);
          ctx.lineTo(apex.x + (baseCx - apex.x) * t1, topY + (footL.y - topY) * t1);
          ctx.stroke();
        }
      }
      circle(apex.x, topY - 2, 4, Math.sin(now / 380 + x) > 0 ? '#ff4757' : '#ffb3ba');
    }
  } else if (f.kind === 'realestate') {
    const inset = f.type === 'Condo Development' ? 0.13 : 0.2;
    const baseH = f.type === 'Office Building' ? 52 : f.type === 'Condo Development' ? 34 : 44;
    const h = baseH + f.up.capacity * 4 + f.up.quality * 2;
    const glass = f.type === 'Office Building' ? '#a8c8e8' : f.type === 'Condo Development' ? '#cfe3d8' : '#e6ddcb';
    const box = isoBox(ctx, x + inset, y + inset, x + 1 - inset, y + 1 - inset, h, { top: '#6b7686', left: glass, right: '#9aa5b5' });
    const rsR = fitScale() * getZoom();
    const seed = Math.floor(G.game.day / 14);
    if (f.type === 'Office Building') {
      // glass tower: stepped penthouse + spire + AC unit
      const tier = isoBox(ctx, x + inset + 0.18, y + inset + 0.18, x + 1 - inset - 0.18, y + 1 - inset - 0.18, h + 9, { top: '#8fa3b8', left: '#bcd6eb', right: '#7d9fc0' });
      isoBox(ctx, x + inset + 0.32, y + inset + 0.3, x + 0.54, y + 0.52, h + 13, { top: '#c5ced8', left: '#aeb9c6', right: '#93a0af' }); // AC box
      const tp = project(x + 0.62, y + 0.5);
      ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1, 1.8 * rsR);
      ctx.beginPath(); ctx.moveTo(tp.x, tp.y - (h + 14) * rsR); ctx.lineTo(tp.x, tp.y - (h + 28) * rsR); ctx.stroke();
      circle(tp.x, tp.y - (h + 29) * rsR, 2 * rsR, Math.sin(now / 500 + x) > 0 ? '#ff4757' : '#ffb3ba');
      // vertical curtain-wall mullions
      ctx.strokeStyle = 'rgba(40,70,110,.22)'; ctx.lineWidth = Math.max(0.8, 1 * rsR);
      [0.25, 0.5, 0.75].forEach(u => { const p0 = facePoint(box.leftFace, u, 0.04), p1 = facePoint(box.leftFace, u, 0.96); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); });
      faceWindows(ctx, box.leftFace, 4, 3, x * 23 + y * 11 + seed, '#ffe9a8');
      faceWindows(ctx, box.rightFace, 4, 3, x * 37 + y * 13 + seed, '#ffe9a8');
    } else if (f.type === 'Apartment Building') {
      // brick walk-up: pitched roof + balconies + entrance canopy
      pitchedRoof(ctx, box.top, 8 * rsR, '#b08968', '#8f6b4a', '#e6ddcb');
      faceWindows(ctx, box.leftFace, 4, 3, x * 23 + y * 11 + seed, '#ffd98a');
      faceWindows(ctx, box.rightFace, 4, 3, x * 37 + y * 13 + seed, '#ffd98a');
      // balcony slabs across both faces between floors
      [0.36, 0.64].forEach(v => {
        faceQuad(ctx, box.leftFace, 0.06, 0.94, v - 0.035, v + 0.025, '#b7a48c');
        faceQuad(ctx, box.rightFace, 0.06, 0.94, v - 0.035, v + 0.025, '#9c8b76');
      });
    } else {
      // condo: sage glass + rooftop pool + sun deck with palms
      const tc2 = box.topCenter;
      polyFill(ctx, box.top.map(p => ({ x: tc2.x + (p.x - tc2.x) * 0.48, y: tc2.y + (p.y - tc2.y) * 0.48 })), '#7fd4e8');
      polyFill(ctx, box.top.map(p => ({ x: tc2.x + (p.x - tc2.x) * 0.44, y: tc2.y + (p.y - tc2.y) * 0.44 - 1.2 * rsR })), 'rgba(255,255,255,.28)');
      const palm = (gx: number, gy: number) => {
        const p = project(gx, gy); const py = p.y - 4 * rsR;
        ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = Math.max(1.2, 1.8 * rsR);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, py); ctx.stroke();
        ctx.fillStyle = '#4a9a5a';
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.beginPath(); ctx.ellipse(p.x + Math.cos(a) * 4 * rsR, py + Math.sin(a) * 2 * rsR, 5 * rsR, 1.8 * rsR, a, 0, 7); ctx.fill(); }
      };
      palm(x + 0.2, y + 0.26); palm(x + 0.78, y + 0.24);
      faceWindows(ctx, box.leftFace, 4, 3, x * 23 + y * 11 + seed, '#ffd98a');
      faceWindows(ctx, box.rightFace, 4, 3, x * 37 + y * 13 + seed, '#ffd98a');
      [0.34, 0.62].forEach(v => {
        faceQuad(ctx, box.leftFace, 0.06, 0.94, v - 0.03, v + 0.02, '#b9d4cc');
        faceQuad(ctx, box.rightFace, 0.06, 0.94, v - 0.03, v + 0.02, '#9dbbb3');
      });
    }
    faceQuad(ctx, box.leftFace, 0.4, 0.62, 0, 0.2, '#3d4756');
    if (f.type === 'Apartment Building') faceQuad(ctx, box.leftFace, 0.36, 0.66, 0.2, 0.25, '#c9b79c'); // canopy
  } else if (f.kind === 'support') {
    const rsS = fitScale() * getZoom();
    const isLab = f.type === 'R&D Lab';
    const box = isoBox(ctx, x + 0.17, y + 0.26, x + 0.85, y + 0.87, 13, { top: isLab ? '#7fd1c0' : '#8b95a5', left: isLab ? '#eef7f5' : '#eef2f6', right: isLab ? '#c5e3dd' : '#c3cedd' });
    const tc = box.topCenter;
    if (isLab) {
      // observatory dome + telescope tube + dish mast + side greenhouse
      ctx.fillStyle = '#7fd1c0';
      ctx.beginPath(); ctx.arc(tc.x, tc.y + 1, 14 * rsS, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4fae9c'; ctx.fillRect(tc.x - 14 * rsS, tc.y, 28 * rsS, 3 * rsS);
      ctx.save(); ctx.translate(tc.x + 3 * rsS, tc.y - 9 * rsS); ctx.rotate(-0.6);
      ctx.fillStyle = '#f4f7fa'; roundRect(0, -3.5 * rsS, 16 * rsS, 7 * rsS, 2 * rsS); ctx.fill();
      ctx.fillStyle = '#2f6f8f'; roundRect(13 * rsS, -4.2 * rsS, 5 * rsS, 8.4 * rsS, 1.5 * rsS); ctx.fill();
      ctx.restore();
      roofDish(ctx, { x: tc.x + 18 * rsS, y: tc.y + 2 * rsS }, rsS * 0.8, now, x + 1);
      faceQuad(ctx, box.rightFace, 0.56, 0.92, 0.1, 0.62, '#bfe3ff'); // greenhouse glass side
      faceWindows(ctx, box.leftFace, 3, 1, x * 5 + y);
    } else {
      // creative agency: billboard on twin posts + striped facade + spotlight star
      ctx.fillStyle = '#5a6472'; ctx.fillRect(tc.x - 13 * rsS, tc.y - 14 * rsS, 2.6 * rsS, 14 * rsS); ctx.fillRect(tc.x + 10.4 * rsS, tc.y - 14 * rsS, 2.6 * rsS, 14 * rsS);
      ctx.fillStyle = '#ffd23f';
      roundRect(tc.x - 18 * rsS, tc.y - 30 * rsS, 36 * rsS, 17 * rsS, 3 * rsS); ctx.fill();
      ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 1.5; ctx.stroke();
      faceText(ctx, [ { x: tc.x - 18 * rsS, y: tc.y - 21.5 * rsS }, { x: tc.x + 18 * rsS, y: tc.y - 21.5 * rsS }, { x: tc.x + 18 * rsS, y: tc.y - 21.5 * rsS }, { x: tc.x - 18 * rsS, y: tc.y - 21.5 * rsS } ] as any, 0.5, 0.5, 0, '', 10, '#fff');
      ctx.font = Math.round(11 * rsS) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3a2b00';
      ctx.fillText('📢', tc.x, tc.y - 21.5 * rsS);
      // striped facade canopy
      for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, i / 6, (i + 1) / 6, 0.52, 0.72, i % 2 ? '#ffffff' : '#f6a821');
      faceQuad(ctx, box.leftFace, 0.1, 0.9, 0.06, 0.48, '#bfe3ff');
      faceWindows(ctx, box.rightFace, 3, 1, x * 5 + y);
    }
    } else {
    const gcol = KIND_COLOR[f.kind] || '#888';
    const box = isoBox(ctx, x + 0.18, y + 0.22, x + 0.85, y + 0.87, 16, { top: 'rgba(0,0,0,.3)', left: gcol, right: gcol });
  }

  if (!opts?.skipLabel) {
  // label pill at the front vertex
  ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const shortType = ({ 'Apartment Building': 'Apartments', 'Office Building': 'Offices', 'Condo Development': 'Condos', 'Electronics Plant': 'Elect. Plant', 'Chemical Plant': 'Chem. Plant' } as Record<string, string>)[f.type] || f.type;
  let lbl = '⭐ ' + shortType + (f.productId ? ' · ' + S.P[f.productId].name : '');
  if (lbl.length > 17) lbl = lbl.slice(0, 16) + '…';
  const lw = Math.min(104, ctx.measureText(lbl).width + 12);
  ctx.fillStyle = 'rgba(18,24,38,.78)';
  roundRect(frontVert.x - lw / 2, frontVert.y + 1, lw, 13, 6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillText(lbl, frontVert.x, frontVert.y + 8);
  // upgrade pips near the back vertex
  const lv = f.up.capacity + f.up.quality + f.up.advertising + f.up.automation;
  if (lv > 0) {
    const bp = project(x + 0.5, y + 0.06);
    ctx.fillStyle = 'rgba(18,24,38,.55)'; roundRect(bp.x - 20, bp.y - 6, Math.min(lv, 8) * 8 + 6, 11, 5); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < Math.min(lv, 8); i++) { ctx.beginPath(); ctx.arc(bp.x - 14 + i * 8, bp.y, 2.6, 0, 7); ctx.fill(); }
  }
  // warnings at the right vertex
  let warn: string | null = null;
  if (f.depleted) warn = '!'; 
  else if (f.kind === 'store' && G.game.day > 2 && (f.stockQty < 5 || f.stockoutDays >= 2)) warn = '⚠';
  else if (f.kind === 'factory' && f.lastProduced === 0 && G.game.day > 3) warn = '⚠';
  if (warn) {
    const rp = project(x + 1, y + 0.5);
    const pulse = 1 + Math.sin(now / 250) * 0.14;
    ctx.save(); ctx.translate(rp.x - 2, rp.y - 8); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('!', 0, 1);
    ctx.restore();
  }
  }
  // selected outline: pulsing tile diamond
  if (f.id === G.selectedFacilityId) {
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(now / 280);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3.5;
    ctx.beginPath();
    tileDiamond(x, y, -0.03).forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function shadeHex(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f)), g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
/** Rival-owned facility: same iso language as player buildings, but in the rival's corporate colour. */
export function drawRivalBuilding(ctx: any, rf: RivalFacility, color: string, emoji: string, rivalName: string, now: number, opts?: { skipLabel?: boolean }): void {
  bindCtx(ctx);
  const { x, y } = rf;
  const c = project(x + 0.5, y + 0.5);
  const fv = project(x + 1, y + 1);
  ctx.save();
  ctx.fillStyle = 'rgba(20,35,25,.25)';
  const prodEmoji = rf.productId ? (PROD_EMOJI[rf.productId] || emoji) : emoji;
  if (rf.kind === 'primary') {
    const pid = rf.productId || '';
    const ground = pid === 'timber' ? '#527f3d' : (pid === 'iron' || pid === 'copper') ? '#9a8f82' : pid === 'crude' ? '#8d8577' : '#a9c46a';
    polyFill(ctx, tileDiamond(x, y, 0.07), ground);
    if (pid === 'timber') {
      const tone = seasonTone(G.game.day);
      [[0.32, 0.34], [0.62, 0.28], [0.48, 0.58]].forEach(o => { const p = project(x + o[0], y + o[1]); drawTree(p.x, p.y + 4, 0.85, tone); });
    } else if (pid === 'iron' || pid === 'copper') {
      const corners = tileDiamond(x, y, 0.2);
      const apex = { x: c.x, y: c.y - 13 };
      polyFill(ctx, [apex, corners[1], corners[2]], '#8d8276');
      polyFill(ctx, [apex, corners[2], corners[3]], '#776c5f');
      polyFill(ctx, [apex, corners[3], corners[0]], '#94887a');
    } else if (pid === 'crude') {
      ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(c.x - 15, c.y + 10); ctx.lineTo(c.x, c.y - 12); ctx.lineTo(c.x + 15, c.y + 10); ctx.stroke();
      ctx.save(); ctx.translate(c.x, c.y - 12); ctx.rotate(Math.sin(now / 900 + x) * 0.09);
      ctx.fillStyle = '#2f2a24'; ctx.fillRect(-16, -3, 36, 5); ctx.restore();
    } else {
      const rowCols = pid === 'cotton' ? ['#7fae4e', '#6f9d43'] : pid === 'milk' ? ['#86bf5e', '#76ad50'] : ['#cfa14a', '#bd8f35'];
      for (let i = 0; i < 4; i++) {
        const g0 = y + 0.18 + i * 0.18, g1 = g0 + 0.08;
        polyFill(ctx, [project(x + 0.12, g0), project(x + 0.88, g0), project(x + 0.88, g1), project(x + 0.12, g1)], rowCols[i % 2]);
      }
      if (pid === 'cotton') for (let i = 0; i < 8; i++) {
        const p = project(x + 0.16 + hash01(i * 7 + x) * 0.68, y + 0.2 + hash01(i * 11 + y) * 0.6);
        circle(p.x, p.y, 2.3, '#ffffff');
      }
      if (pid === 'milk') [[0.32, 0.55], [0.68, 0.4]].forEach(o => {
        const p = project(x + o[0], y + o[1]);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(p.x, p.y, 8, 4.5, 0, 0, 7); ctx.fill();
        circle(p.x - 2, p.y, 2.4, '#333333');
      });
    }
    const rs2 = fitScale() * getZoom();
    ctx.font = Math.round(15 * rs2) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, c.x, c.y - 4); // company logo on the ground/roof
  } else {
    const rs = fitScale() * getZoom();
    const isStore = rf.kind === 'store';
    const pid = rf.productId || '';
    const CRATE_DOT: Record<string, string> = { bread: '#c98a3e', cheese: '#f4c542', cake: '#d81b60', toys: '#e63946' };
    if (isStore) {
      // per-product store silhouette (matches the player's storefront archetypes), in corporate colour
      const SROOF: Record<string, string> = { bread: 'gable', cheese: 'steep', cake: 'mansard', furniture: 'parapet', apparel: 'gable', electronics: 'flat', toys: 'parapet' };
      const isShowroom = rf.type === 'Showroom';
      const roof = isShowroom ? 'flat' : (SROOF[pid] || 'gable');
      const h = isShowroom ? 18 : (pid === 'cake' || pid === 'apparel' || pid === 'electronics' ? 14 : 13);
      const box = isoBox(ctx, x + 0.14, y + 0.18, x + 0.87, y + 0.87, h, { top: shadeHex(color, 1.24), left: shadeHex(color, 0.94), right: shadeHex(color, 0.68) });
      if (roof === 'gable') pitchedRoof(ctx, box.top, 6 * rs, shadeHex(color, 1.12), shadeHex(color, 0.84), shadeHex(color, 1.32));
      else if (roof === 'steep') pitchedRoof(ctx, box.top, 11 * rs, '#8a5a33', '#5f3a20', '#d9c7a3');
      else if (roof === 'mansard') {
        const c = box.topCenter;
        const cap = box.top.map((p: any) => ({ x: c.x + (p.x - c.x) * 0.5, y: c.y + (p.y - c.y) * 0.5 - 8 * rs }));
        polyFill(ctx, [box.top[3], box.top[2], cap[2], cap[3]], shadeHex(color, 1.05));
        polyFill(ctx, [box.top[2], box.top[1], cap[1], cap[2]], shadeHex(color, 0.75));
        polyFill(ctx, cap, '#f9dbe9');
      } else if (roof === 'parapet') roofParapet(ctx, box.top, 4 * rs, shadeHex(color, 1.05), shadeHex(color, 0.72));
      faceQuad(ctx, box.rightFace, 0.04, 0.96, 0.8, 1.0, shadeHex(color, 0.6));
      faceText(ctx, box.rightFace, 0.5, 0.9, -0.46365, prodEmoji, 9 * rs, '#ffffff');
      if (isShowroom) {
        faceQuad(ctx, box.leftFace, 0.06, 0.94, 0.05, 0.72, '#bfe3ff');
        faceQuad(ctx, box.rightFace, 0.06, 0.6, 0.05, 0.68, '#d7ecff');
      } else {
        faceQuad(ctx, box.leftFace, 0.1, 0.9, 0.06, 0.58, '#bfe3ff');
        if (pid === 'bread' || pid === 'apparel') {
          const awn = pid === 'apparel' ? '#e6c15a' : '#d64545';
          for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, i / 6, (i + 1) / 6, 0.56, 0.74, i % 2 ? '#ffffff' : awn);
        } else if (pid === 'cake') {
          faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.56, 0.66, '#f9dbe9');
        }
      }
      faceQuad(ctx, box.rightFace, 0.62, 0.92, 0.04, 0.5, '#7a4a33');
      // per-product props
      if (pid === 'toys' || pid === 'cake') bunting(ctx, project(x + 0.2, y + 0.82), project(x + 0.8, y + 0.82), rs);
      if (pid === 'electronics') roofDish(ctx, box.topCenter, rs, now, x);
      if (pid === 'furniture') billboard(ctx, box.topCenter.x, box.topCenter.y - 11 * rs, 30 * rs, 12 * rs, shadeHex(color, 0.6), prodEmoji, rs);
      if (CRATE_DOT[pid]) {
        const cp = project(x + 0.19, y + 0.94);
        isoBox(ctx, x + 0.08, y + 0.9, x + 0.3, y + 0.99, 4.5, { top: '#c89a5b', left: '#9c6b3a', right: '#7d522b' });
        circle(cp.x - 3 * rs, cp.y - 7 * rs, 2.6 * rs, CRATE_DOT[pid]);
      }
      ctx.font = Math.round(15 * rs) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(emoji, box.topCenter.x, box.topCenter.y + 1); // company logo painted on the roof
    } else {
      // factory: industry roof silhouette + corporate colour + chimney smoke + product furniture
      const FROOF: Record<string, string> = { flour: 'gable', bread: 'gable', cake: 'gable', cheese: 'gable', apparel: 'gable', lumber: 'saw', fabric: 'saw', steel: 'saw', tools: 'saw', circuit: 'saw', plastic: 'saw' };
      const roof = FROOF[pid] || 'flat';
      const h = 20 + (roof === 'saw' ? 3 : 0);
      const box = isoBox(ctx, x + 0.16, y + 0.2, x + 0.86, y + 0.86, h, { top: shadeHex(color, 1.24), left: shadeHex(color, 0.94), right: shadeHex(color, 0.66) });
      const tc = box.topCenter;
      if (roof === 'gable') pitchedRoof(ctx, box.top, 7 * rs, shadeHex(color, 1.12), shadeHex(color, 0.84), shadeHex(color, 1.3));
      else if (roof === 'saw') sawtoothRoof(ctx, box.top, 4, 8 * rs, shadeHex(color, 1.14), '#bfe0f0');
      else {
        roofParapet(ctx, box.top, 3.5 * rs, shadeHex(color, 1.05), shadeHex(color, 0.72));
        polyFill(ctx, box.top.map((p: any) => ({ x: tc.x + (p.x - tc.x) * 0.6, y: tc.y + (p.y - tc.y) * 0.6 - 1.5 * rs })), 'rgba(255,255,255,.18)');
      }
      smoker(ctx, 0.2, 0.14, 34, true, now, x);
      if (pid === 'steel') {
        smoker(ctx, 0.76, 0.14, 27, true, now, x + 3);
        const chTop2 = project(x + 0.26, y + 0.21);
        for (let i = 0; i < 4; i++) {
          const fl = hash01(x * 13 + i * 7 + Math.floor(now / 130));
          ctx.globalAlpha = 0.5 + fl * 0.5;
          circle(chTop2.x + (hash01(i * 31 + x) - 0.5) * 8 * rs, chTop2.y - 36 * rs - fl * 8 * rs, (1.2 + fl * 1.4) * rs, '#ffb35c');
        }
        ctx.globalAlpha = 1;
      }
      faceWindows(ctx, box.leftFace, 3, 1, x * 17 + y * 7, pid === 'steel' ? '#ffb35c' : '#ffe9a8');
      faceWindows(ctx, box.rightFace, 3, 1, x * 29 + y * 11, pid === 'steel' ? '#ffb35c' : '#ffe9a8');
      faceQuad(ctx, box.leftFace, 0.4, 0.6, 0, 0.42, '#5d4a33');
      faceQuad(ctx, box.leftFace, 0.06, 0.94, 0.82, 0.97, shadeHex(color, 0.7));
      faceText(ctx, box.leftFace, 0.5, 0.895, 0.46365, prodEmoji, 10 * rs, '#ffffff');
      switch (pid) {
        case 'flour':
          isoBox(ctx, x + 0.78, y + 0.3, x + 0.95, y + 0.5, 27, { top: '#e8edf2', left: '#c3cedd', right: '#9fb0c4' });
          break;
        case 'cheese':
          isoBox(ctx, x + 0.03, y + 0.62, x + 0.15, y + 0.8, 9, { top: '#dbeafe', left: '#f4f6fa', right: '#b9c9dc' });
          isoBox(ctx, x + 0.16, y + 0.72, x + 0.26, y + 0.88, 7, { top: '#dbeafe', left: '#f4f6fa', right: '#b9c9dc' });
          break;
        case 'lumber':
          for (let i = 0; i < 3; i++) {
            const p = project(x + 0.22, y + 0.88 + i * 0.09);
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(0.46365);
            ctx.fillStyle = '#8a5a33'; roundRect(-11 * rs, -3 * rs, 22 * rs, 6 * rs, 3 * rs); ctx.fill();
            ctx.fillStyle = '#d9b380'; ctx.beginPath(); ctx.arc(-9 * rs, 0, 2.6 * rs, 0, 7); ctx.fill();
            ctx.restore();
          }
          break;
        case 'plastic':
          isoBox(ctx, x + 0.6, y + 0.08, x + 0.79, y + 0.29, 15, { top: '#d7e6ee', left: '#aebfd2', right: '#8aa2ba' });
          isoBox(ctx, x + 0.79, y + 0.2, x + 0.96, y + 0.4, 12, { top: '#d7e6ee', left: '#aebfd2', right: '#8aa2ba' });
          break;
        case 'circuit': case 'electronics':
          roofDish(ctx, tc, rs, now, x);
          break;
        case 'cake': case 'toys':
          bunting(ctx, box.top[3], box.top[2], rs);
          break;
        case 'bread': case 'apparel': {
          const awnCol = pid === 'apparel' ? '#e6c15a' : '#ffffff';
          for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, 0.3 + i * 0.07, 0.3 + (i + 1) * 0.07, 0.52, 0.72, i % 2 ? '#ffffff' : awnCol);
          break;
        }
        case 'fabric':
          isoBox(ctx, x + 0.03, y + 0.58, x + 0.2, y + 0.74, 5, { top: '#5d9691', left: '#7fb5b0', right: '#4a7a76' });
          isoBox(ctx, x + 0.05, y + 0.6, x + 0.21, y + 0.75, 9, { top: '#a8d8d2', left: '#7fb5b0', right: '#5d9691' });
          isoBox(ctx, x + 0.07, y + 0.62, x + 0.22, y + 0.76, 13, { top: '#d3ece8', left: '#7fb5b0', right: '#5d9691' });
          break;
        case 'tools':
          isoBox(ctx, x + 0.04, y + 0.66, x + 0.2, y + 0.82, 6, { top: '#3d4756', left: '#2e3742', right: '#232b34' });
          isoBox(ctx, x + 0.07, y + 0.69, x + 0.24, y + 0.8, 10, { top: '#4a5768', left: '#3d4756', right: '#2e3742' });
          break;
        case 'furniture':
          faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.08, 0.55, '#cfe8ff');
          billboard(ctx, tc.x, tc.y - 13 * rs, 30 * rs, 13 * rs, shadeHex(color, 0.72), prodEmoji, rs);
          break;
        case 'autos':
          faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.08, 0.55, '#cfe8ff');
          faceQuad(ctx, box.rightFace, 0.08, 0.92, 0.08, 0.55, '#a8c8e8');
          billboard(ctx, tc.x, tc.y - 13 * rs, 32 * rs, 13 * rs, shadeHex(color, 0.72), prodEmoji, rs);
          break;
      }
      ctx.font = Math.round(15 * rs) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(emoji, box.topCenter.x, box.topCenter.y + 1); // company logo painted on the roof
    }
  }
  if (!opts?.skipLabel) {
  ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const shortName = rivalName.split(' ')[0];
  let lbl = shortName + ' · ' + (rf.productId ? S.P[rf.productId].name : rf.type);
  if (lbl.length > 18) lbl = lbl.slice(0, 17) + '…';
  const lw = Math.min(112, ctx.measureText(lbl).width + 12);
  ctx.fillStyle = 'rgba(18,24,38,.78)';
  roundRect(fv.x - lw / 2, fv.y + 1, lw, 13, 6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillText(lbl, fv.x, fv.y + 8);
  }
  ctx.restore();
}

/** Background local building occupying a plot (bought out when a company builds there).
    Several archetypes per kind (hash-varied) so town blocks feel hand-built, not stamped. */
export function drawNeutralBuilding(ctx: any, neu: NeutralPlot, now: number): void {
  bindCtx(ctx);
  const { x, y } = neu;
  const rs = fitScale() * getZoom();
  const h = hash01(x * 7 + y * 13 + neu.cityId * 3);
  const h2 = hash01(x * 31 + y * 17 + neu.cityId * 5 + 9);
  const h3 = hash01(x * 53 + y * 11 + neu.cityId * 7 + 3);
  ctx.save();
  if (neu.kind === 'house') {
    const PAL = [
      { body: '#efe4cf', roof: '#b0604c' }, { body: '#d9e3ea', roof: '#5f7891' },
      { body: '#e6d4b8', roof: '#7a8a5a' }, { body: '#f0dfd3', roof: '#96566b' },
      { body: '#dfe7d5', roof: '#6f6256' }, { body: '#e9dcc9', roof: '#4f7a8a' },
    ];
    const pal = PAL[Math.floor(h * PAL.length) % PAL.length];
    const v = Math.floor(h2 * 4) % 4;
    if (v === 0) { // gable cottage + chimney + windows
      const box = isoBox(ctx, x + 0.25, y + 0.28, x + 0.76, y + 0.78, 8, { top: pal.roof, left: pal.body, right: shadeHex(pal.body, 0.82) });
      pitchedRoof(ctx, box.top, 5.5 * rs, pal.roof, shadeHex(pal.roof, 0.82), pal.body);
      faceQuad(ctx, box.leftFace, 0.42, 0.6, 0, 0.42, '#7a4a2b');
      faceQuad(ctx, box.leftFace, 0.12, 0.3, 0.3, 0.68, '#9fd3eb');
      faceQuad(ctx, box.rightFace, 0.16, 0.38, 0.3, 0.66, '#9fd3eb');
      isoBox(ctx, x + 0.58, y + 0.26, x + 0.66, y + 0.34, 13, { top: '#6e5a50', left: '#9a8174', right: '#7d675c' });
    } else if (v === 1) { // two-storey townhouse with hip roof, two window rows
      const box = isoBox(ctx, x + 0.26, y + 0.28, x + 0.74, y + 0.76, 13, { top: pal.roof, left: shadeHex(pal.body, 1.02), right: shadeHex(pal.body, 0.8) });
      hipRoof(ctx, box.top, 4 * rs, shadeHex(pal.roof, 1.05), shadeHex(pal.roof, 0.8), shadeHex(pal.roof, 0.9), shadeHex(pal.roof, 0.95));
      faceWindows(ctx, box.leftFace, 2, 2, x * 13 + y);
      faceWindows(ctx, box.rightFace, 2, 2, x * 7 + y);
      faceQuad(ctx, box.leftFace, 38 / 100, 0.6, 0, 0.28, '#7a4a2b');
    } else if (v === 2) { // modern flat-roof house with parapet terrace + glazing
      const box = isoBox(ctx, x + 0.22, y + 0.26, x + 0.78, y + 0.78, 8, { top: '#cfd4d9', left: pal.body, right: shadeHex(pal.body, 0.84) });
      roofParapet(ctx, box.top, 3.2 * rs, shadeHex('#cfd4d9', 0.86), shadeHex('#cfd4d9', 0.68));
      faceQuad(ctx, box.leftFace, 0.12, 0.68, 0.14, 0.82, '#a8d6ee');
      faceQuad(ctx, box.leftFace, 0.72, 0.88, 0, 0.78, '#6f5a49');
      faceQuad(ctx, box.rightFace, 0.16, 0.62, 0.18, 0.8, '#92c4e0');
      polyFill(ctx, box.top.map(p => ({ x: box.topCenter.x + (p.x - box.topCenter.x) * 0.55, y: box.topCenter.y + (p.y - box.topCenter.y) * 0.55 - 1.2 * rs })), '#7cb56f');
    } else { // hip-roof bungalow with porch line
      const box = isoBox(ctx, x + 0.27, y + 0.3, x + 0.76, y + 0.78, 7, { top: pal.roof, left: pal.body, right: shadeHex(pal.body, 0.82) });
      hipRoof(ctx, box.top, 5 * rs, pal.roof, shadeHex(pal.roof, 0.82), pal.roof, pal.roof);
      faceQuad(ctx, box.leftFace, 0.3, 0.72, 0.28, 0.72, '#9fd3eb');
      faceQuad(ctx, box.leftFace, 0.4, 0.62, 0, 0.32, '#7a4a2b');
    }
  } else if (neu.kind === 'shop') {
    const STYLES = [
      { wall: '#f1e7d3', acc: '#d64545' }, { wall: '#e7eef2', acc: '#2a9d8f' }, { wall: '#f4ead8', acc: '#e8873a' },
      { wall: '#ece4f2', acc: '#7b5ea7' }, { wall: '#eef0e4', acc: '#3a78e8' }, { wall: '#f3e4e0', acc: '#c0392b' },
    ];
    const st = STYLES[Math.floor(h * STYLES.length) % STYLES.length];
    const v = Math.floor(h2 * 3) % 3;
    const box = isoBox(ctx, x + 0.17, y + 0.24, x + 0.85, y + 0.86, v === 1 ? 12 : 10, { top: shadeHex(st.acc, 1.05), left: st.wall, right: shadeHex(st.wall, 0.82) });
    roofParapet(ctx, box.top, 2.6 * rs, st.acc, shadeHex(st.acc, 0.74));
    faceQuad(ctx, box.rightFace, 0.06, 0.94, 0.82, 0.97, shadeHex(st.acc, 0.78));
    faceQuad(ctx, box.leftFace, 0.1, 0.9, 0.08, 0.52, '#bfe3ff');
    if (v === 0) {
      for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, i / 6, (i + 1) / 6, 0.55, 0.74, i % 2 ? '#ffffff' : st.acc);
    } else if (v === 1) {
      billboard(ctx, box.topCenter.x, box.topCenter.y - 8 * rs, 26 * rs, 11 * rs, st.acc, '🛍️', rs);
    } else {
      faceQuad(ctx, box.leftFace, 0.78, 0.93, 0.1, 0.48, '#7a4a33');
    }
    faceQuad(ctx, box.rightFace, 0.64, 0.9, 0.04, 0.5, '#7a4a33');
  } else if (neu.kind === 'office') {
    const GLASS = [
      { left: '#b9cdec', right: '#8ea9c9' },
      { left: '#c2d6c9', right: '#93b0a1' },
      { left: '#d4c9d9', right: '#a799b3' },
    ];
    const g = GLASS[Math.floor(h * GLASS.length) % GLASS.length];
    const v = Math.floor(h2 * 2) % 2;
    const hh = v === 0 ? 19 : 24;
    const box = isoBox(ctx, x + 0.22, y + 0.25, x + 0.8, y + 0.82, hh, { top: '#8b99ab', left: g.left, right: g.right });
    if (v === 0) {
      roofParapet(ctx, box.top, 2.4 * rs, '#9fadbd', '#7c8999');
      isoBox(ctx, x + 0.32, y + 0.36, x + 0.5, y + 0.5, 4, { top: '#c5ced8', left: '#aeb9c6', right: '#93a0af' });
      faceWindows(ctx, box.leftFace, 3, 3, x * 3 + y * 7);
      faceWindows(ctx, box.rightFace, 3, 3, x * 11 + y * 5);
    } else {
      isoBox(ctx, x + 0.32, y + 0.35, x + 0.7, y + 0.72, hh + 7, { top: '#a4b2c2', left: '#c5d5e8', right: '#96abc2' });
      const tp = project(x + 0.51, y + 0.53);
      ctx.strokeStyle = '#6b7686'; ctx.lineWidth = Math.max(1, 1.6 * rs);
      ctx.beginPath(); ctx.moveTo(tp.x, tp.y - (hh + 7) * rs); ctx.lineTo(tp.x, tp.y - (hh + 17) * rs); ctx.stroke();
      circle(tp.x, tp.y - (hh + 18) * rs, 1.8 * rs, '#e63946');
      faceWindows(ctx, box.leftFace, 3, 4, x * 3 + y * 7);
      faceWindows(ctx, box.rightFace, 3, 4, x * 11 + y * 5);
    }
  } else {
    const GLASS = ['#9fb3d0', '#a9c2c0', '#bdb4cf', '#c4cbd6'];
    const gcol = GLASS[Math.floor(h * GLASS.length) % GLASS.length];
    const hh = 26 + Math.floor(h2 * 12);
    const box = isoBox(ctx, x + 0.3, y + 0.32, x + 0.73, y + 0.76, hh, { top: '#7b8898', left: gcol, right: '#7d8898' });
    faceWindows(ctx, box.leftFace, 2, 5, x * 5 + y * 3 + Math.floor(G.game.day / 14));
    faceWindows(ctx, box.rightFace, 2, 5, x * 9 + y * 7 + Math.floor(G.game.day / 14));
    isoBox(ctx, x + 0.38, y + 0.4, x + 0.66, y + 0.68, hh + 8, { top: '#8fa3b8', left: '#aeb9c9', right: '#93a5ba' });
    const tp = project(x + 0.52, y + 0.54);
    if (h3 < 0.55) {
      ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1, 1.6 * rs);
      ctx.beginPath(); ctx.moveTo(tp.x, tp.y - (hh + 8) * rs); ctx.lineTo(tp.x, tp.y - (hh + 22) * rs); ctx.stroke();
      circle(tp.x, tp.y - (hh + 23) * rs, 2 * rs, Math.sin(now / 500 + x) > 0 ? '#ff4757' : '#ffb3ba');
    } else {
      isoBox(ctx, x + 0.44, y + 0.46, x + 0.6, y + 0.62, hh + 13, { top: '#cbd5e1', left: '#9aa8ba', right: '#7f8ea2' });
    }
  }
  ctx.restore();
}

/** Floating nameplate pill (drawn in the labels pass, always on top of buildings). */
// Placed label rectangles (per frame) so nameplates never pile up on each other.
interface LabelRect { x0: number; y0: number; x1: number; y1: number }
let labelRects: LabelRect[] = [];
export function resetLabelRects(): void { labelRects = []; }
function rectsOverlap(a: LabelRect, b: LabelRect, pad = 2): boolean {
  return a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
}
/** Modern nameplate pill with accent dot and pointer notch. Returns width (0 if skipped by decluttering). */
function drawLabelPill(ctx: any, cx: number, cy: number, text: string, accent: string, opts?: { force?: boolean; highlight?: boolean; small?: boolean }): number {
  const fsz = opts?.small ? 10 : 11;
  ctx.font = '700 ' + fsz + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width;
  const w = Math.ceil(tw + 26), h = opts?.small ? 16 : 18;
  const rect: LabelRect = { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 + 5 };
  if (!opts?.force && labelRects.some(r => rectsOverlap(r, rect))) return 0;
  labelRects.push(rect);
  const hi = !!opts?.highlight;
  // pointer notch
  polyFill(ctx, [{ x: cx - 4.5, y: cy + h / 2 - 1.5 }, { x: cx + 4.5, y: cy + h / 2 - 1.5 }, { x: cx, y: cy + h / 2 + 5 }], hi ? '#f6a821' : 'rgba(13,22,38,.92)');
  ctx.fillStyle = hi ? '#fff4d6' : 'rgba(13,22,38,.92)';
  roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = hi ? '#f6a821' : 'rgba(255,255,255,.22)'; ctx.lineWidth = hi ? 1.6 : 1; ctx.stroke();
  circle(cx - w / 2 + 9, cy, 3.2, accent);
  ctx.fillStyle = hi ? '#3a2700' : '#ffffff';
  ctx.font = '700 ' + fsz + 'px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx - w / 2 + 17, cy + 0.5, w - 21);
  return w;
}
function drawWarnBadge(ctx: any, x: number, y: number, now: number, glyph: string): void {
  const pulse = 1 + Math.sin(now / 250) * 0.14;
  ctx.save(); ctx.translate(x, y); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(glyph, 0, 1);
  ctx.restore();
}
export function drawPlayerLabel(ctx: any, f: Facility, now: number): void {
  bindCtx(ctx);
  const { x, y } = f;
  const shortType = ({ 'Apartment Building': 'Apartments', 'Office Building': 'Offices', 'Condo Development': 'Condos', 'Electronics Plant': 'Elect. Plant', 'Chemical Plant': 'Chem. Plant' } as Record<string, string>)[f.type] || f.type;
  let lbl = '⭐ ' + shortType + (f.productId ? ' · ' + S.P[f.productId].name : '');
  if (lbl.length > 17) lbl = lbl.slice(0, 16) + '…';
  let warn: string | null = null;
  if (f.offlineDays && f.offlineDays > 0) warn = '🛠';
  else if (f.depleted) warn = '!';
  else if (f.kind === 'store' && G.game.day > 2 && (f.stockQty < 5 || f.stockoutDays >= 2)) warn = '⚠';
  else if (f.kind === 'factory' && f.lastProduced === 0 && G.game.day > 3) warn = '⚠';
  const lv = f.up.capacity + f.up.quality + f.up.advertising + f.up.automation;
  const isSel = f.id === G.selectedFacilityId;
  const priority = isSel || !!(G.hoverTile && G.hoverTile.x === x && G.hoverTile.y === y);
  if (f.kind === 'media') { // mast buildings: nameplate stays at ground level, mast rises behind it
    const fv = project(x + 1, y + 1);
    const w = drawLabelPill(ctx, fv.x, fv.y + 9, lbl, '#fca311', { force: priority, highlight: isSel });
    if (!w) return;
    if (lv > 0) { ctx.fillStyle = isSel ? '#c97a00' : '#ffd23f'; for (let i = 0; i < Math.min(lv, 8); i++) { ctx.beginPath(); ctx.arc(fv.x - (Math.min(lv, 8) - 1) * 4 + i * 8, fv.y - 3, 2.4, 0, 7); ctx.fill(); } }
    return;
  }
  let hgt = 13;
  if (f.kind === 'primary') hgt = 16;
  else if (f.kind === 'factory') hgt = 22 + f.up.capacity * 2 + (['saw', 'gable'].includes(FACTORY_ROOF_FOR(f.productId || '')) ? 8 : 0);
  else if (f.kind === 'store') hgt = (f.type === 'Showroom' ? 17 : 13) + (!f.type.includes('Showroom') && ['bread', 'cheese', 'cake', 'furniture', 'apparel'].includes(f.productId || '') ? 6 : 0);
  else if (f.kind === 'realestate') hgt = f.type === 'Office Building' ? 84 : f.type === 'Condo Development' ? 36 : 54;
  else if (f.kind === 'support') hgt = f.type === 'R&D Lab' ? 30 : 46;
  const c = project(x + 0.5, y + 0.5);
  const ly = c.y - hgt * fitScale() * getZoom() - 10;
  const w = drawLabelPill(ctx, c.x, ly, lbl, '#fca311', { force: priority, highlight: isSel });
  if (!w) return;
  if (lv > 0) { ctx.fillStyle = isSel ? '#c97a00' : '#ffd23f'; for (let i = 0; i < Math.min(lv, 8); i++) { ctx.beginPath(); ctx.arc(c.x - (Math.min(lv, 8) - 1) * 4 + i * 8, ly - 12, 2.4, 0, 7); ctx.fill(); } }
  if (warn) drawWarnBadge(ctx, c.x + w / 2 + 9, ly, now, warn);
}
export function drawRivalLabel(ctx: any, rf: RivalFacility, color: string, rivalName: string): void {
  bindCtx(ctx);
  const { x, y } = rf;
  const pid = rf.productId || '';
  let hgt = rf.kind === 'primary' ? 10 : rf.kind === 'store' ? 13 : 20;
  if (rf.kind === 'factory' && ['flour', 'bread', 'cake', 'lumber', 'furniture', 'fabric', 'apparel'].includes(pid)) hgt += 7;
  if (rf.kind === 'store' && ['bread', 'cheese', 'cake', 'furniture', 'apparel'].includes(pid)) hgt += 6;
  const shortName = rivalName.split(' ')[0];
  let lbl = shortName + ' · ' + (rf.productId ? S.P[rf.productId].name : rf.type);
  if (lbl.length > 18) lbl = lbl.slice(0, 17) + '…';
  const c = project(x + 0.5, y + 0.5);
  // rival labels are decluttered: drawn only when they do not collide with existing labels
  drawLabelPill(ctx, c.x, c.y - hgt * fitScale() * getZoom() - 10, lbl, color, { force: false, small: true });
}
