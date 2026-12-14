import { CITIES } from './data.js';
import type { Facility } from './state.js';

export const MAP_W = 12, MAP_H = 9;
export function trafficAt(x: number, y: number, cityId?: number): number {
  cityId = cityId || 0;
  const cx = 6.5, cy = 4.2;
  const d = Math.sqrt((x - cx) * (x - cx) * 0.7 + (y - cy) * (y - cy));
  let t = 1.55 - d * 0.13;
  if (cityId === 1 && x >= 10) t *= 1.18;       // Portside waterfront is busy
  else if (x >= 10) t *= 0.8;                    // industrial east: fewer shoppers
  if (x <= 1) t *= 0.72;                         // leafy suburbs
  t *= (CITIES[cityId] ? CITIES[cityId].trafficScale : 1);
  return Math.max(0.35, Math.min(1.7, t));
}
export function districtAt(x: number, y: number, cityId?: number): string {
  cityId = cityId || 0;
  if (cityId === 1 && x >= 10) return 'Waterfront';
  if (x >= 10) return 'Port & Industry';
  if (x <= 1) return 'Suburbs';
  const t = trafficAt(x, y, cityId);
  if (t > 1.25) return 'City Centre';
  if (t > 0.95) return 'High Street';
  return 'Residential';
}
export function cityOf(f: Facility) { return CITIES[f.cityId || 0] || CITIES[0]; }
