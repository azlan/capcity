/* Isometric projection helpers. Logical grid is still 12x9 tiles; grid coords
   (gx, gy) are continuous — integer corners are tile corners, x.5 is a tile centre. */
export const ISO = { tw: 90, th: 45, ox: 413, oy: 100 };
export interface Pt { x: number; y: number }

export function project(gx: number, gy: number): Pt {
  return { x: ISO.ox + (gx - gy) * (ISO.tw / 2), y: ISO.oy + (gx + gy) * (ISO.th / 2) };
}
export function unproject(px: number, py: number): Pt {
  const a = (px - ISO.ox) / (ISO.tw / 2);
  const b = (py - ISO.oy) / (ISO.th / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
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
  const up = (p: Pt): Pt => ({ x: p.x, y: p.y - height });
  const leftFace = [left, front, up(front), up(left)];
  const rightFace = [front, right, up(right), up(front)];
  const top = [up(back), up(right), up(front), up(left)];
  polyFill(ctx, leftFace, colors.left);
  polyFill(ctx, rightFace, colors.right);
  polyFill(ctx, top, colors.top);
  const topCenter = { x: (back.x + front.x) / 2, y: (back.y + front.y) / 2 - height };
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