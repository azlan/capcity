/* Isometric building rendering: one painter per facility, drawn in grid order by map.ts. */
import * as S from '../sim/index.js';
import type { Facility, RivalFacility } from '../sim/index.js';
import { G } from './app-state.js';
import { PROD_EMOJI, KIND_COLOR } from './format.js';
import { bindCtx, hash01, circle, drawTree, drawIcon, roundRect, seasonTone } from './primitives.js';
import { project, tileDiamond, polyFill, isoBox, faceQuad, fitScale, getZoom } from './iso.js';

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

export function drawBuilding(ctx: any, f: Facility, now: number): void {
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

  const iconDisc = (gx: number, gy: number, dy: number, r: number, fontPx: number, emoji?: string) => {
    const p = project(gx, gy);
    drawIcon(p.x, p.y + dy, r, emoji || buildingEmoji(f), fontPx);
  };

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
    iconDisc(x + 0.84, y + 0.16, -8, 10, 14);
  } else if (f.kind === 'factory') {
    const palettes = [['#e89b4a', '#c07a30', '#9a6a3d'], ['#d97b4f', '#b85f3a', '#8a5638'], ['#8fa3b8', '#6f8499', '#5d6d7d'], ['#a8b596', '#869671', '#71805f'], ['#c9a86a', '#a9884e', '#8a6f3f']];
    const pal = palettes[Math.floor(hash01(x * 19 + y * 23) * 5) % 5];
    const box = isoBox(ctx, x + 0.16, y + 0.2, x + 0.86, y + 0.86, 19 + f.up.capacity * 2, { top: pal[2], left: pal[0], right: pal[1] });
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
    faceWindows(ctx, box.leftFace, 3, 1, x * 17 + y * 7);
    faceWindows(ctx, box.rightFace, 3, 1, x * 29 + y * 11);
    faceQuad(ctx, box.leftFace, 0.4, 0.6, 0, 0.42, '#5d4a33'); // door
    const fp = box.front;
    drawIcon(fp.x, fp.y - 12, 11, buildingEmoji(f), 16);
  } else if (f.kind === 'store') {
    const col = KIND_COLOR[f.kind];
    const box = isoBox(ctx, x + 0.14, y + 0.18, x + 0.87, y + 0.87, 13, { top: col, left: '#f4f6fa', right: '#c3cedd' });
    // sign band along the top of the right face
    faceQuad(ctx, box.rightFace, 0.06, 0.94, 0.8, 1.0, col);
    // striped awning along the top of the left face
    const awn = ['#d64545', '#2a9d8f', '#7b5ea7', '#e8873a', '#3a78e8'][Math.floor(hash01(x * 13 + y * 29) * 5) % 5];
    for (let i = 0; i < 8; i++) faceQuad(ctx, box.leftFace, i / 8, (i + 1) / 8, 0.52, 0.76, i % 2 ? '#ffffff' : awn);
    // shop window on the left face with the product inside
    faceQuad(ctx, box.leftFace, 0.22, 0.78, 0.06, 0.48, '#bfe3ff');
    const wc = { x: box.front.x - 14, y: box.front.y - 9 };
    drawIcon(wc.x, wc.y, 10, buildingEmoji(f), 14);
    faceQuad(ctx, box.rightFace, 0.62, 0.9, 0.05, 0.5, '#8a4a33'); // side door
  } else if (f.kind === 'media') {
    if (f.type === 'Newspaper') {
      const box = isoBox(ctx, x + 0.16, y + 0.24, x + 0.86, y + 0.86, 16, { top: '#8a7f68', left: '#e8e2d5', right: '#c9c0ab' });
      faceWindows(ctx, box.leftFace, 3, 1, x * 7 + y);
      faceWindows(ctx, box.rightFace, 3, 1, x * 11 + y);
      drawIcon(box.front.x, box.front.y - 10, 11, '📰', 16);
    } else {
      const base = isoBox(ctx, x + 0.24, y + 0.42, x + 0.78, y + 0.86, 9, { top: '#8a3a5c', left: '#e56399', right: '#c14b7e' });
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
      circle(apex.x, topY - 2, 4, Math.sin(now / 380 + x) > 0 ? '#ff4757' : '#ffb3ba');
      drawIcon(base.front.x, base.front.y - 5, 10, buildingEmoji(f), 13);
    }
  } else if (f.kind === 'realestate') {
    const inset = f.type === 'Condo Development' ? 0.13 : 0.2;
    const baseH = f.type === 'Office Building' ? 52 : f.type === 'Condo Development' ? 34 : 44;
    const h = baseH + f.up.capacity * 4 + f.up.quality * 2;
    const glass = ['#a8c8e8', '#e6ddcb', '#b7cdc0', '#d9d2c2', '#b9c4d6'][Math.floor(hash01(x * 29 + y * 31) * 5) % 5];
    polyFill(ctx, tileDiamond(x, y, inset).map(p => ({ x: p.x + 14, y: p.y + 9 })), 'rgba(20,40,20,.16)'); // long sun shadow
    const box = isoBox(ctx, x + inset, y + inset, x + 1 - inset, y + 1 - inset, h, { top: '#6b7686', left: glass, right: '#9aa5b5' });
    const seed = Math.floor(G.game.day / 14);
    faceWindows(ctx, box.leftFace, 4, 3, x * 23 + y * 11 + seed, f.type === 'Office Building' ? '#ffe9a8' : '#ffd98a');
    faceWindows(ctx, box.rightFace, 4, 3, x * 37 + y * 13 + seed, f.type === 'Office Building' ? '#ffe9a8' : '#ffd98a');
    faceQuad(ctx, box.leftFace, 0.4, 0.62, 0, 0.22, '#3d4756');
    const tl = box.top[3];
    drawIcon(tl.x + 4, tl.y + 12, 10, buildingEmoji(f), 13);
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
    drawIcon(box.front.x - 10, box.front.y - 7, 10, buildingEmoji(f), 14);
  } else {
    const gcol = KIND_COLOR[f.kind] || '#888';
    const box = isoBox(ctx, x + 0.18, y + 0.22, x + 0.85, y + 0.87, 16, { top: 'rgba(0,0,0,.3)', left: gcol, right: gcol });
    drawIcon(box.front.x, box.front.y - 9, 11, buildingEmoji(f), 16);
  }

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
export function drawRivalBuilding(ctx: any, rf: RivalFacility, color: string, emoji: string, rivalName: string, now: number): void {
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
      for (let i = 0; i < 4; i++) {
        const g0 = y + 0.18 + i * 0.18, g1 = g0 + 0.08;
        polyFill(ctx, [project(x + 0.12, g0), project(x + 0.88, g0), project(x + 0.88, g1), project(x + 0.12, g1)], i % 2 ? '#bd8f35' : '#cfa14a');
      }
    }
    drawIcon(project(x + 0.84, y + 0.16).x, project(x + 0.84, y + 0.16).y - 8, 10, prodEmoji, 14);
    const rs2 = fitScale() * getZoom();
    ctx.font = Math.round(15 * rs2) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, c.x, c.y - 4); // company logo on the ground/roof
  } else {
    const box = isoBox(ctx, x + 0.16, y + 0.2, x + 0.86, y + 0.86, rf.kind === 'store' ? 13 : 20, { top: shadeHex(color, 1.2), left: color, right: shadeHex(color, 0.72) });
    if (rf.kind === 'factory') {
      const tc = box.topCenter;
      polyFill(ctx, box.top.map(p => ({ x: tc.x + (p.x - tc.x) * 0.55, y: tc.y + (p.y - tc.y) * 0.55 })), 'rgba(255,255,255,.20)');
    }
    faceWindows(ctx, box.leftFace, 3, 1, x * 7 + y * 13);
    const rs = fitScale() * getZoom();
    ctx.font = Math.round(15 * rs) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, box.topCenter.x, box.topCenter.y + 1); // logo painted on the roof
    drawIcon(box.front.x, box.front.y - 10, 11, prodEmoji, 15);
  }
  ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const shortName = rivalName.split(' ')[0];
  let lbl = shortName + ' · ' + (rf.productId ? S.P[rf.productId].name : rf.type);
  if (lbl.length > 18) lbl = lbl.slice(0, 17) + '…';
  const lw = Math.min(112, ctx.measureText(lbl).width + 12);
  ctx.fillStyle = 'rgba(18,24,38,.78)';
  roundRect(fv.x - lw / 2, fv.y + 1, lw, 13, 6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillText(lbl, fv.x, fv.y + 8);
  ctx.restore();
}
