/* Isometric building rendering: one painter per facility, drawn in grid order by map.ts. */
import * as S from '../sim/index.js';
import type { Facility, RivalFacility, NeutralPlot } from '../sim/index.js';
import { G } from './app-state.js';
import { PROD_EMOJI, KIND_COLOR } from './format.js';
import { bindCtx, hash01, circle, drawTree, drawIcon, roundRect, seasonTone } from './primitives.js';
import { project, tileDiamond, polyFill, isoBox, faceQuad, facePoint, fitScale, getZoom } from './iso.js';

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
  // ground shadow (screen ellipse ahead of the front corner)
  ctx.fillStyle = 'rgba(20,35,25,.25)';
  ctx.beginPath(); ctx.ellipse(center.x + 4, frontVert.y - 4, 34, 10, 0, 0, 7); ctx.fill();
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
    const FACTORY_STYLES: Record<string, { pal: [string, string, string]; prop: string }> = {
      flour: { pal: ['#d9b96a', '#bfa04e', '#9a7f3d'], prop: 'silo' },
      bread: { pal: ['#e0a05a', '#c47f3d', '#9a6230'], prop: 'awning' },
      cake: { pal: ['#e8a7c3', '#d17ba2', '#b25a84'], prop: 'bunting' },
      cheese: { pal: ['#eef2f6', '#d7e2ee', '#aebfd2'], prop: 'churn' },
      lumber: { pal: ['#b08968', '#8f6b4a', '#6f5138'], prop: 'logs' },
      furniture: { pal: ['#c98a5a', '#a96f42', '#85603c'], prop: 'showroom' },
      fabric: { pal: ['#7fb5b0', '#5d9691', '#4a7a76'], prop: 'bolts' },
      apparel: { pal: ['#b39ddb', '#9578c9', '#7760ad'], prop: 'awning' },
      steel: { pal: ['#8a8f98', '#6d727b', '#4f545e'], prop: 'furnace' },
      tools: { pal: ['#9aa5ad', '#7d8894', '#626d78'], prop: 'anvil' },
      plastic: { pal: ['#9fd3d9', '#74b6c2', '#58949f'], prop: 'tanks' },
      circuit: { pal: ['#7fa6d9', '#5d87bd', '#476c99'], prop: 'dish' },
      electronics: { pal: ['#a8b6e8', '#8798cf', '#6a7cb3'], prop: 'dish' },
      toys: { pal: ['#f2a65a', '#e8873a', '#c96a28'], prop: 'bunting' },
      autos: { pal: ['#5d6d7e', '#46586a', '#37485a'], prop: 'showroom' },
    };
    const rsF = fitScale() * getZoom();
    const style = FACTORY_STYLES[f.productId || ''] || { pal: ['#e89b4a', '#c07a30', '#9a6a3d'] as [string, string, string], prop: 'none' };
    const pal = style.pal;
    const box = isoBox(ctx, x + 0.16, y + 0.2, x + 0.86, y + 0.86, 19 + f.up.capacity * 2, { top: shadeHex(pal[0], 1.22), left: pal[0], right: pal[1] });
    if (['flour', 'bread', 'cake', 'lumber', 'furniture', 'fabric', 'apparel'].includes(f.productId || '')) {
      pitchedRoof(ctx, box.top, 7 * rsF, shadeHex(pal[0], 1.12), shadeHex(pal[1], 1.05), pal[1]);
    }
    // roof inset panel
    const tc = box.topCenter;
    polyFill(ctx, box.top.map(p => ({ x: tc.x + (p.x - tc.x) * 0.55, y: tc.y + (p.y - tc.y) * 0.55 })), 'rgba(255,255,255,.20)');
    // chimney at the back corner + smoke while producing
    isoBox(ctx, x + 0.2, y + 0.14, x + 0.32, y + 0.28, 34, { top: '#7c3a2d', left: '#b0604c', right: '#9c4a3a' });
    if (f.lastProduced > 0) {
      const chTop = project(x + 0.26, y + 0.21);
      for (let i = 0; i < 3; i++) {
        const ph = ((now / 1500) + i / 3 + x * 0.13) % 1;
        ctx.globalAlpha = 0.38 * (1 - ph);
        circle(chTop.x + ph * 12, chTop.y - 34 - ph * 20, 4 + ph * 7, ['#eef2f6', '#dfe6ee', '#f6f8fa'][i % 3]);
      }
      ctx.globalAlpha = 1;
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
    }  } else if (f.kind === 'media') {
    if (f.type === 'Newspaper') {
      const box = isoBox(ctx, x + 0.16, y + 0.24, x + 0.86, y + 0.86, 16, { top: '#8a7f68', left: '#e8e2d5', right: '#c9c0ab' });
      pitchedRoof(ctx, box.top, 6 * fitScale() * getZoom(), '#a3937a', '#8a7f68', '#e8e2d5');
      faceWindows(ctx, box.leftFace, 3, 1, x * 7 + y);
      faceWindows(ctx, box.rightFace, 3, 1, x * 11 + y);
    } else {
      const base = isoBox(ctx, x + 0.24, y + 0.42, x + 0.78, y + 0.86, 9, { top: '#8a3a5c', left: '#e56399', right: '#c14b7e' });
      billboard(ctx, base.topCenter.x, base.topCenter.y - 8 * fitScale() * getZoom(), 30 * fitScale() * getZoom(), 12 * fitScale() * getZoom(), '#8a3a5c', buildingEmoji(f), fitScale() * getZoom());
      const footL = project(x + 0.26, y + 0.82), footR = project(x + 0.74, y + 0.82);
      const apex = project(x + 0.5, y + 0.3);
      const topY = apex.y - (f.type === 'TV Station' ? 46 : 34);
      ctx.strokeStyle = '#5a6472'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(footL.x, footL.y); ctx.lineTo(apex.x, topY);
      ctx.moveTo(footR.x, footR.y); ctx.lineTo(apex.x, topY);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 5; i++) {
        const t = i / 5;
        const lx = footL.x + (apex.x - footL.x) * t, rx = footR.x + (apex.x - footR.x) * t;
        const yy = footL.y + (topY - footL.y) * t;
        ctx.beginPath(); ctx.moveTo(lx, yy); ctx.lineTo(rx, yy); ctx.stroke();
      }
      if (f.type === 'TV Station') {
        ctx.fillStyle = '#d7dee8';
        ctx.beginPath(); ctx.arc(apex.x + 11, topY + 20, 8, -0.4, 2.2); ctx.lineTo(apex.x + 11, topY + 20); ctx.closePath(); ctx.fill();
      }
      if (f.type === 'Radio Station') { // red/white striped mast
        const rsM = fitScale() * getZoom();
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
    polyFill(ctx, tileDiamond(x, y, inset).map(p => ({ x: p.x + 14, y: p.y + 9 })), 'rgba(20,40,20,.16)'); // long sun shadow
    const box = isoBox(ctx, x + inset, y + inset, x + 1 - inset, y + 1 - inset, h, { top: '#6b7686', left: glass, right: '#9aa5b5' });
    const rsR = fitScale() * getZoom();
    if (f.type === 'Office Building') {
      isoBox(ctx, x + inset + 0.18, y + inset + 0.18, x + 1 - inset - 0.18, y + 1 - inset - 0.18, h + 9 * rsR, { top: '#8fa3b8', left: '#a8c8e8', right: '#7d9fc0' }); // stepped penthouse tier
    } else if (f.type === 'Apartment Building') {
      pitchedRoof(ctx, box.top, 8 * rsR, '#b08968', '#8f6b4a', '#e6ddcb');
    }
    if (f.type === 'Condo Development') {
      const tc2 = box.topCenter;
      polyFill(ctx, box.top.map(p => ({ x: tc2.x + (p.x - tc2.x) * 0.42, y: tc2.y + (p.y - tc2.y) * 0.42 })), '#7fd4e8'); // rooftop pool
    }
    const seed = Math.floor(G.game.day / 14);
    faceWindows(ctx, box.leftFace, 4, 3, x * 23 + y * 11 + seed, f.type === 'Office Building' ? '#ffe9a8' : '#ffd98a');
    faceWindows(ctx, box.rightFace, 4, 3, x * 37 + y * 13 + seed, f.type === 'Office Building' ? '#ffe9a8' : '#ffd98a');
    faceQuad(ctx, box.leftFace, 0.4, 0.62, 0, 0.22, '#3d4756');
  } else if (f.kind === 'support') {
    const box = isoBox(ctx, x + 0.17, y + 0.26, x + 0.85, y + 0.87, 13, { top: f.type === 'R&D Lab' ? '#7fd1c0' : '#8b95a5', left: '#eef2f6', right: '#c3cedd' });
    if (f.type === 'R&D Lab') {
      ctx.fillStyle = '#7fd1c0';
      ctx.beginPath(); ctx.arc(box.topCenter.x, box.topCenter.y + 1, 14, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4fae9c'; ctx.fillRect(box.topCenter.x - 14, box.topCenter.y, 28, 4);
    } else {
      ctx.fillStyle = '#5a6472'; ctx.fillRect(box.topCenter.x - 2, box.topCenter.y - 16, 4, 16);
      ctx.fillStyle = '#ffd23f';
      roundRect(box.topCenter.x - 17, box.topCenter.y - 31, 34, 15, 3); ctx.fill();
      ctx.strokeStyle = '#bfa035'; ctx.lineWidth = 1.5; ctx.stroke();
      drawIcon(box.topCenter.x, box.topCenter.y - 23, 7, '📢', 10);
    }
    faceWindows(ctx, box.leftFace, 3, 1, x * 5 + y);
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
  ctx.beginPath(); ctx.ellipse(c.x + 4, fv.y - 4, 30, 8, 0, 0, 7); ctx.fill();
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
    const box = isoBox(ctx, x + 0.16, y + 0.2, x + 0.86, y + 0.86, isStore ? 13 : 20, { top: shadeHex(color, 1.2), left: color, right: shadeHex(color, 0.72) });
    const tc = box.topCenter;
    const pid = rf.productId || '';
    if (!isStore) {
      // factory: pitched roof for food/wood/textile lines, chimney + smoke, per-product prop
      if (['flour', 'bread', 'cake', 'lumber', 'furniture', 'fabric', 'apparel'].includes(pid)) {
        pitchedRoof(ctx, box.top, 7 * rs, shadeHex(color, 1.12), shadeHex(color, 0.85), shadeHex(color, 1.28));
      }
      isoBox(ctx, x + 0.2, y + 0.14, x + 0.32, y + 0.28, 34, { top: '#7c3a2d', left: '#b0604c', right: '#9c4a3a' });
      const chTop = project(x + 0.26, y + 0.21);
      for (let i = 0; i < 3; i++) {
        const ph = ((now / 1500) + i / 3 + x * 0.13) % 1;
        ctx.globalAlpha = 0.38 * (1 - ph);
        circle(chTop.x + ph * 12, chTop.y - 34 - ph * 20, 4 + ph * 7, ['#eef2f6', '#dfe6ee', '#f6f8fa'][i % 3]);
      }
      ctx.globalAlpha = 1;
      faceWindows(ctx, box.leftFace, 3, 1, x * 17 + y * 7, pid === 'steel' ? '#ffb35c' : '#ffe9a8');
      faceWindows(ctx, box.rightFace, 3, 1, x * 29 + y * 11, pid === 'steel' ? '#ffb35c' : '#ffe9a8');
      faceQuad(ctx, box.leftFace, 0.4, 0.6, 0, 0.42, '#5d4a33');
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
        case 'steel':
          for (let i = 0; i < 4; i++) {
            const fl = hash01(x * 13 + i * 7 + Math.floor(now / 130));
            ctx.globalAlpha = 0.5 + fl * 0.5;
            circle(chTop.x + (hash01(i * 31 + x) - 0.5) * 8 * rs, chTop.y - 36 * rs - fl * 8 * rs, (1.2 + fl * 1.4) * rs, '#ffb35c');
          }
          ctx.globalAlpha = 1;
          break;
        case 'plastic':
          isoBox(ctx, x + 0.6, y + 0.08, x + 0.79, y + 0.29, 15, { top: '#d7e6ee', left: '#aebfd2', right: '#8aa2ba' });
          isoBox(ctx, x + 0.79, y + 0.2, x + 0.96, y + 0.4, 12, { top: '#d7e6ee', left: '#aebfd2', right: '#8aa2ba' });
          break;
        case 'circuit':
        case 'electronics': {
          ctx.strokeStyle = '#5a6472'; ctx.lineWidth = Math.max(1.4, 2 * rs);
          ctx.beginPath(); ctx.moveTo(tc.x, tc.y); ctx.lineTo(tc.x, tc.y - 11 * rs); ctx.stroke();
          ctx.fillStyle = '#d7dee8';
          ctx.beginPath(); ctx.arc(tc.x + 5 * rs, tc.y - 11 * rs, 6 * rs, -0.4, 2.2); ctx.lineTo(tc.x + 5 * rs, tc.y - 11 * rs); ctx.closePath(); ctx.fill();
          circle(tc.x, tc.y - 12 * rs, 1.8 * rs, Math.sin(now / 400 + x) > 0 ? '#ff4757' : '#ffb3b0');
          break;
        }
        case 'cake':
        case 'toys': {
          const e0 = box.top[3], e1 = box.top[2];
          const flagCols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'];
          ctx.strokeStyle = 'rgba(60,50,40,.6)'; ctx.lineWidth = Math.max(1, 1.2 * rs);
          ctx.beginPath();
          for (let i = 0; i <= 5; i++) {
            const tt = i / 5;
            const px = e0.x + (e1.x - e0.x) * tt, py = e0.y + (e1.y - e0.y) * tt + Math.sin(tt * Math.PI) * 5 * rs;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
          for (let i = 0; i < 5; i++) {
            const tt = (i + 0.5) / 5;
            const px = e0.x + (e1.x - e0.x) * tt, py = e0.y + (e1.y - e0.y) * tt + Math.sin(tt * Math.PI) * 5 * rs;
            const fw = 6 * rs;
            polyFill(ctx, [{ x: px - fw / 2, y: py }, { x: px + fw / 2, y: py }, { x: px, y: py + 6 * rs }], flagCols[i % flagCols.length]);
          }
          break;
        }
        case 'bread':
        case 'apparel': {
          const awnCol = pid === 'apparel' ? '#7b5ea7' : '#d64545';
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
        case 'autos':
          faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.08, 0.55, '#cfe8ff');
          faceQuad(ctx, box.rightFace, 0.08, 0.92, 0.08, 0.55, '#a8c8e8');
          billboard(ctx, tc.x, tc.y - 13 * rs, 30 * rs, 13 * rs, shadeHex(color, 0.72), prodEmoji, rs);
          break;
      }
    } else {
      // store: pitched roofs for most shops, signature awning + sign in corporate colour; showroom keeps full glass
      const isShowroom = rf.type === 'Showroom';
      if (!isShowroom && ['bread', 'cheese', 'cake', 'furniture', 'apparel'].includes(pid)) {
        pitchedRoof(ctx, box.top, 6 * rs, shadeHex(color, 1.12), shadeHex(color, 0.85), shadeHex(color, 1.28));
      }
      faceQuad(ctx, box.rightFace, 0.06, 0.94, 0.8, 1.0, shadeHex(color, 0.8));
      faceText(ctx, box.rightFace, 0.5, 0.9, -0.46365, prodEmoji, 9 * rs, '#ffffff');
      if (isShowroom) {
        faceQuad(ctx, box.leftFace, 0.08, 0.92, 0.06, 0.6, '#cfe8ff');
        faceQuad(ctx, box.rightFace, 0.08, 0.5, 0.06, 0.6, '#a8c8e8');
      } else {
        for (let i = 0; i < 8; i++) faceQuad(ctx, box.leftFace, i / 8, (i + 1) / 8, 0.52, 0.76, i % 2 ? '#ffffff' : shadeHex(color, 0.85));
        faceQuad(ctx, box.leftFace, 0.22, 0.78, 0.06, 0.48, '#bfe3ff');
      }
      faceQuad(ctx, box.rightFace, 0.62, 0.9, 0.05, 0.5, '#8a4a33');
    }
    ctx.font = Math.round(15 * rs) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, box.topCenter.x, box.topCenter.y + 1); // company logo painted on the roof
  }  if (!opts?.skipLabel) {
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

/** Background local building occupying a plot (bought out when a company builds there). */
export function drawNeutralBuilding(ctx: any, neu: NeutralPlot, now: number): void {
  bindCtx(ctx);
  const { x, y } = neu;
  const c = project(x + 0.5, y + 0.5);
  const fv = project(x + 1, y + 1);
  const rs = fitScale() * getZoom();
  const h = hash01(x * 7 + y * 13 + neu.cityId * 3);
  ctx.save();
  ctx.fillStyle = 'rgba(20,35,25,.22)';
  ctx.beginPath(); ctx.ellipse(c.x + 3, fv.y - 3, 26, 7, 0, 0, 7); ctx.fill();
  if (neu.kind === 'house') {
    const bodies = ['#e8dcc8', '#d9c8a9', '#cfd8dc', '#e3cdb4'];
    const roofs = ['#b0604c', '#7a8a9a', '#a37a4a', '#5d7a6a'];
    const bi = Math.floor(h * 4) % 4;
    const box = isoBox(ctx, x + 0.24, y + 0.26, x + 0.78, y + 0.78, 9, { top: roofs[bi], left: bodies[bi], right: shadeHex(bodies[bi], 0.85) });
    pitchedRoof(ctx, box.top, 5 * rs, roofs[bi], shadeHex(roofs[bi], 0.85), bodies[bi]);
    faceQuad(ctx, box.leftFace, 0.42, 0.6, 0, 0.4, '#7a4a2b');
  } else if (neu.kind === 'shop') {
    const accs = ['#d64545', '#2a9d8f', '#e8873a', '#7b5ea7'];
    const acc = accs[Math.floor(h * 4) % 4];
    const box = isoBox(ctx, x + 0.16, y + 0.22, x + 0.86, y + 0.86, 10, { top: acc, left: '#f2ead8', right: '#d8cbb2' });
    faceQuad(ctx, box.rightFace, 0.06, 0.94, 0.8, 1.0, acc);
    for (let i = 0; i < 6; i++) faceQuad(ctx, box.leftFace, i / 6, (i + 1) / 6, 0.52, 0.72, i % 2 ? '#ffffff' : acc);
    faceQuad(ctx, box.leftFace, 0.2, 0.8, 0.08, 0.46, '#bfe3ff');
  } else if (neu.kind === 'office') {
    const box = isoBox(ctx, x + 0.22, y + 0.24, x + 0.8, y + 0.8, 20, { top: '#8fa3b8', left: '#b9c4d6', right: '#93a5ba' });
    faceWindows(ctx, box.leftFace, 3, 3, x * 3 + y * 7);
    faceWindows(ctx, box.rightFace, 3, 3, x * 11 + y * 5);
  } else {
    const box = isoBox(ctx, x + 0.3, y + 0.3, x + 0.72, y + 0.74, 30, { top: '#74808e', left: '#9aa5b5', right: '#7d8898' });
    isoBox(ctx, x + 0.38, y + 0.38, x + 0.66, y + 0.68, 36, { top: '#8fa3b8', left: '#aeb9c9', right: '#93a5ba' });
    faceWindows(ctx, box.leftFace, 2, 4, x * 5 + y * 3);
  }
  ctx.restore();
}

/** Floating nameplate pill (drawn in the labels pass, always on top of buildings). */
function drawLabelPill(ctx: any, cx: number, cy: number, text: string, accent: string): number {
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = Math.min(130, ctx.measureText(text).width + 16);
  ctx.fillStyle = 'rgba(10,15,25,.35)'; roundRect(cx - w / 2 + 1.5, cy - 6.5, w, 17, 8); ctx.fill();
  ctx.fillStyle = 'rgba(18,24,38,.88)'; roundRect(cx - w / 2, cy - 8.5, w, 17, 8); ctx.fill();
  ctx.fillStyle = accent; ctx.fillRect(cx - w / 2 + 1.5, cy - 6.5, 4, 13);
  ctx.fillStyle = '#ffffff'; ctx.fillText(text, cx + 2, cy + 0.5);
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
  if (f.depleted) warn = '!';
  else if (f.kind === 'store' && G.game.day > 2 && (f.stockQty < 5 || f.stockoutDays >= 2)) warn = '⚠';
  else if (f.kind === 'factory' && f.lastProduced === 0 && G.game.day > 3) warn = '⚠';
  const lv = f.up.capacity + f.up.quality + f.up.advertising + f.up.automation;
  if (f.kind === 'media') { // mast buildings: nameplate stays at ground level, mast rises behind it
    const fv = project(x + 1, y + 1);
    const w = drawLabelPill(ctx, fv.x, fv.y + 9, lbl, '#fca311');
    if (lv > 0) { ctx.fillStyle = '#ffd23f'; for (let i = 0; i < Math.min(lv, 8); i++) { ctx.beginPath(); ctx.arc(fv.x - (Math.min(lv, 8) - 1) * 4 + i * 8, fv.y - 3, 2.4, 0, 7); ctx.fill(); } }
    return;
  }
  let hgt = 13;
  if (f.kind === 'primary') hgt = 16;
  else if (f.kind === 'factory') hgt = 20 + f.up.capacity * 2 + (['flour', 'bread', 'cake', 'lumber', 'furniture', 'fabric', 'apparel'].includes(f.productId || '') ? 7 : 0);
  else if (f.kind === 'store') hgt = (f.type === 'Showroom' ? 17 : 13) + (!f.type.includes('Showroom') && ['bread', 'cheese', 'cake', 'furniture', 'apparel'].includes(f.productId || '') ? 6 : 0);
  else if (f.kind === 'realestate') hgt = f.type === 'Office Building' ? 61 : f.type === 'Condo Development' ? 34 : 52;
  else if (f.kind === 'support') hgt = 13;
  const c = project(x + 0.5, y + 0.5);
  const ly = c.y - hgt - 10;
  const w = drawLabelPill(ctx, c.x, ly, lbl, '#fca311');
  if (lv > 0) { ctx.fillStyle = '#ffd23f'; for (let i = 0; i < Math.min(lv, 8); i++) { ctx.beginPath(); ctx.arc(c.x - (Math.min(lv, 8) - 1) * 4 + i * 8, ly - 12, 2.4, 0, 7); ctx.fill(); } }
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
  drawLabelPill(ctx, c.x, c.y - hgt - 10, lbl, color);
}
