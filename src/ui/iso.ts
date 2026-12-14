/* Isometric projection helpers. Logical grid is still 12x9 tiles; grid coords
   (gx, gy) are continuous — integer corners are tile corners, x.5 is a tile centre. */
export const ISO = { tw: 90, th: 45, ox: 413, oy: 100 };
export interface Pt { x: number; y: number }

// Camera: canvas backing size is set by map.ts (matches displayed box, no distortion).
// fitScale() sizes the city (21x21 diag extent + margins) to the canvas; zoom multiplies it.
let zoom = 1;
let panX = 0, panY = 0;
let canvasW = 960, canvasH = 720;
export function setCanvasSize(w: number, h: number): void { canvasW = w; canvasH = h; }
export function fitScale(): number { return Math.min(canvasW / 1980, canvasH / 1030); } // 24x18 city extent + margins
export function getZoom(): number { return zoom; }
export function getPan(): Pt { return { x: panX, y: panY }; }
export function setPan(x: number, y: number): void { panX = x; panY = y; }
export function resetCamera(): void { zoom = 1; panX = 0; panY = 0; }
export function project(gx: number, gy: number): Pt {
  const s = fitScale() * zoom;
  return {
    x: canvasW / 2 + ((gx - gy) - 1.5) * (ISO.tw * s / 2) + panX,
    y: canvasH / 2 + ((gx + gy) - 10.5) * (ISO.th * s / 2) + panY,
  };
}
export function unproject(px: number, py: number): Pt {
  const s = fitScale() * zoom;
  const a = (px - panX - canvasW / 2) / (ISO.tw * s / 2) + 1.5;
  const b = (py - panY - canvasH / 2) / (ISO.th * s / 2) + 10.5;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}
/** Set zoom (clamped 0.55-3x). If an anchor screen point is given, the grid point under it stays fixed. */
export function setZoom(z: number, anchorPx?: number, anchorPy?: number): void {
  const nz = Math.max(0.55, Math.min(4, z));
  if (anchorPx !== undefined && anchorPy !== undefined) {
    const g = unproject(anchorPx, anchorPy);
    const fs = fitScale();
    panX += ((g.x - g.y) - 1.5) * (ISO.tw * fs / 2) * (zoom - nz);
    panY += ((g.x + g.y) - 10.5) * (ISO.th * fs / 2) * (zoom - nz);
  }
  zoom = nz;
}
export function lerpPt(p: Pt, q: Pt, t: number): Pt {
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}
export function polyPath(ctx: any, pts: Pt[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.closePath();
}
export function polyFill(ctx: any, pts: Pt[], fill: string): void {
  polyPath(ctx, pts); ctx.fillStyle = fill; ctx.fill();
}
/** Diamond corners of tile (x,y) inset by `inset` tiles on every side: [top, right, bottom, left]. */
export function tileDiamond(x: number, y: number, inset = 0): Pt[] {
  return [
    project(x + inset, y + inset),
    project(x + 1 - inset, y + inset),
    project(x + 1 - inset, y + 1 - inset),
    project(x + inset, y + 1 - inset),
  ];
}
export interface IsoBoxColors { top: string; left: string; right: string }
export interface IsoBoxResult { top: Pt[]; leftFace: Pt[]; rightFace: Pt[]; front: Pt; topCenter: Pt }
/** Extruded iso box over grid rect (gx0,gy0)-(gx1,gy1). Faces are [bottomLeft, bottomRight, topRight, topLeft]. */
export function isoBox(ctx: any, gx0: number, gy0: number, gx1: number, gy1: number, height: number, colors: IsoBoxColors): IsoBoxResult {
  const back = project(gx0, gy0);
  const right = project(gx1, gy0);
  const front = project(gx1, gy1);
  const left = project(gx0, gy1);
  const H = height * fitScale() * zoom; // heights scale with footprint (fit + zoom), else buildings pancake at high zoom
  const up = (p: Pt): Pt => ({ x: p.x, y: p.y - H });
  const leftFace = [left, front, up(front), up(left)];
  const rightFace = [front, right, up(right), up(front)];
  const top = [up(back), up(right), up(front), up(left)];
  polyFill(ctx, leftFace, colors.left);
  polyFill(ctx, rightFace, colors.right);
  polyFill(ctx, top, colors.top);
  // crisp rim + corner edge for readable silhouettes at any zoom
  const edgeW = Math.max(0.8, 1.1 * fitScale() * zoom);
  ctx.strokeStyle = 'rgba(15,28,45,.20)'; ctx.lineWidth = edgeW; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(top[0].x, top[0].y); ctx.lineTo(top[1].x, top[1].y); ctx.lineTo(top[2].x, top[2].y); ctx.lineTo(top[3].x, top[3].y); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(front.x, front.y); ctx.lineTo(up(front).x, up(front).y); ctx.stroke();
  // faint top-face sheen (lighter strip along the back-left edge)
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = edgeW;
  ctx.beginPath(); ctx.moveTo(top[0].x, top[0].y); ctx.lineTo(top[3].x, top[3].y); ctx.lineTo(top[2].x, top[2].y); ctx.stroke();
  const topCenter = { x: (back.x + front.x) / 2, y: (back.y + front.y) / 2 - H };
  return { top, leftFace, rightFace, front, topCenter };
}
/** Bilinear point on a quad face: u along bottom edge, v from bottom (0) to top (1). */
export function facePoint(face: Pt[], u: number, v: number): Pt {
  const bottom = lerpPt(face[0], face[1], u);
  const top = lerpPt(face[3], face[2], u);
  return lerpPt(bottom, top, v);
}
export function faceQuad(ctx: any, face: Pt[], u0: number, u1: number, v0: number, v1: number, fill: string): void {
  polyFill(ctx, [facePoint(face, u0, v0), facePoint(face, u1, v0), facePoint(face, u1, v1), facePoint(face, u0, v1)], fill);
}