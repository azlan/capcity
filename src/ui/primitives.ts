let ctx: any = null;
export function bindCtx(c) { ctx = c; }
export function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
export function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
export function drawTree(x, y, s) {
  ctx.fillStyle = 'rgba(20,40,20,.22)';
  ctx.beginPath(); ctx.ellipse(x + 3 * s, y + 8 * s, 9 * s, 3.5 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a4a2b'; ctx.fillRect(x - 1.5 * s, y, 3 * s, 9 * s);
  circle(x, y - 6 * s, 8.5 * s, '#3e7d32');
  circle(x - 5 * s, y - 2 * s, 6 * s, '#4c8f3e');
  circle(x + 5 * s, y - 3 * s, 6.5 * s, '#579e47');
  circle(x - 2 * s, y - 9 * s, 3 * s, 'rgba(190,230,160,.7)');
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
