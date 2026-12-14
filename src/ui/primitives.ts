let ctx: any = null;
export function bindCtx(c) { ctx = c; }
export function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
export function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
export interface TreeTone { dark: string; mid: string; light: string; hi: string }
export function seasonTone(day: number): TreeTone {
  const m = Math.floor(((day - 1) % 360) / 30);
  if (m === 11 || m <= 1) return { dark: '#49665a', mid: '#5d8570', light: '#74977f', hi: 'rgba(225,242,232,.85)' }; // winter
  if (m <= 4) return { dark: '#3e7d32', mid: '#55a047', light: '#74c25e', hi: 'rgba(255,205,225,.8)' }; // spring blossom
  if (m <= 7) return { dark: '#2f6e2a', mid: '#45973a', light: '#63b34e', hi: 'rgba(205,240,150,.8)' }; // summer
  return { dark: '#8a5a26', mid: '#bd7a2e', light: '#dda244', hi: 'rgba(255,215,145,.85)' }; // autumn
}
export function drawTree(x, y, s, tone?: TreeTone) {
  const t = tone || { dark: '#3e7d32', mid: '#4c8f3e', light: '#579e47', hi: 'rgba(190,230,160,.7)' };
  ctx.fillStyle = 'rgba(20,40,20,.22)';
  ctx.beginPath(); ctx.ellipse(x + 3 * s, y + 8 * s, 9 * s, 3.5 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a4a2b'; ctx.fillRect(x - 1.5 * s, y, 3 * s, 9 * s);
  if (hash01(x * 3.1 + y * 7.7) < 0.35) { // pine: stacked triangles
    ctx.fillStyle = t.dark;
    ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 2 * s); ctx.lineTo(x, y - 17 * s); ctx.lineTo(x + 8 * s, y - 2 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = t.mid;
    ctx.beginPath(); ctx.moveTo(x - 6.5 * s, y - 8 * s); ctx.lineTo(x, y - 20 * s); ctx.lineTo(x + 6.5 * s, y - 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = t.light;
    ctx.beginPath(); ctx.moveTo(x - 4.5 * s, y - 13 * s); ctx.lineTo(x, y - 22 * s); ctx.lineTo(x + 4.5 * s, y - 13 * s); ctx.closePath(); ctx.fill();
    circle(x, y - 21 * s, 1.8 * s, t.hi);
  } else { // round canopy tree
    circle(x, y - 6 * s, 8.5 * s, t.dark);
    circle(x - 5 * s, y - 2 * s, 6 * s, t.mid);
    circle(x + 5 * s, y - 3 * s, 6.5 * s, t.light);
    circle(x - 2 * s, y - 9 * s, 3 * s, t.hi);
  }
}
// Pseudo-3D box: front face at (x,y,w,h), extruded up-right by depth.
export function drawBox(x, y, w, h, depth, front, side, roof) {
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.moveTo(x + w, y); ctx.lineTo(x + w + depth, y - depth); ctx.lineTo(x + w + depth, y + h - depth); ctx.lineTo(x + w, y + h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + depth, y - depth); ctx.lineTo(x + w + depth, y - depth); ctx.lineTo(x + w, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = front;
  roundRect(x, y, w, h, 3); ctx.fill();
}
export function drawIcon(x, y, r, emoji, fontPx) {
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,33,61,.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.font = (fontPx || 20) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(emoji, x, y + 1);
}

export function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
