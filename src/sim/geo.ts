import { CITIES } from './data.js';
import type { Facility } from './state.js';

export const MAP_W = 24, MAP_H = 18; // 432 plots/city = 4x the original 12x9 land
function hash01(n: number): number { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
const TRAFFIC_HUBS = [
  { x: 12, y: 9, a: 1.05, sig: 3.4 },   // main centre
  { x: 5, y: 5, a: 0.55, sig: 2.3 }, { x: 19, y: 5, a: 0.55, sig: 2.3 },
  { x: 5, y: 13, a: 0.55, sig: 2.3 }, { x: 19, y: 13, a: 0.55, sig: 2.3 },
];
export function trafficAt(x: number, y: number, cityId?: number): number {
  cityId = cityId || 0;
  let t = 0.35;
  for (const hub of TRAFFIC_HUBS) {
    const dx = x - hub.x, dy = y - hub.y;
    const d2 = dx * dx * 0.7 + dy * dy;
    t += hub.a * Math.exp(-d2 / (2 * hub.sig * hub.sig));
  }
  if ((x % 3 === 0 || x % 3 === 2) && (y % 3 === 0 || y % 3 === 2)) t += 0.08; // avenue-corner premium
  t += (hash01(x * 31 + y * 17 + cityId * 7) - 0.5) * 0.14; // scattered micro-peaks
  if (cityId === 1 && x >= MAP_W - 2) t *= 1.18; // Portside waterfront is busy
  else if (x >= MAP_W - 2) t *= 0.8;             // industrial east: fewer shoppers
  if (x <= 1) t *= 0.72;                         // leafy suburbs
  t *= (CITIES[cityId] ? CITIES[cityId].trafficScale : 1);
  return Math.max(0.35, Math.min(1.7, t));
}
export function districtAt(x: number, y: number, cityId?: number): string {
  cityId = cityId || 0;
  if (cityId === 1 && x >= MAP_W - 2) return 'Waterfront';
  if (x >= MAP_W - 2) return 'Port & Industry';
  if (x <= 1) return 'Suburbs';
  const t = trafficAt(x, y, cityId);
  if (t > 1.25) return 'City Centre';
  if (t > 0.95) return 'High Street';
  return 'Residential';
}
export function cityOf(f: Facility) { return CITIES[f.cityId || 0] || CITIES[0]; }
/** Land price by foot traffic (rescaled economy x10): suburbs ~$84k to prime peaks ~$2.07M. */
export function landPrice(x: number, y: number, cityId = 0): number {
  const c = CITIES[cityId] || CITIES[0];
  const t = trafficAt(x, y, cityId);
  return Math.round((30000 * Math.pow(1.9, t * 4) * c.landFactor) / 100) * 100;
}
/** Buyout price for an occupied plot: land × (2 + 4·traffic) — prime occupied plots reach ~$18M. */
export function landBuyoutPrice(x: number, y: number, cityId = 0): number {
  return Math.round(landPrice(x, y, cityId) * (2 + 4 * trafficAt(x, y, cityId)));
}
