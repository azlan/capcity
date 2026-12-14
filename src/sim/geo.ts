import { CITIES } from './data.js';
import type { Facility } from './state.js';

export const MAP_W = 24, MAP_H = 18; // 432 plots/city = 4x the original 12x9 land
export function trafficAt(x: number, y: number, cityId?: number): number {
  cityId = cityId || 0;
  const cx = MAP_W / 2, cy = MAP_H / 2;
  const d = Math.sqrt((x - cx) * (x - cx) * 0.7 + (y - cy) * (y - cy));
  let t = 1.55 - d * 0.075;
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
/** Land price by foot traffic: cheap suburbs (~$5k) to prime centre plots (~$100k). */
export function landPrice(x: number, y: number, cityId = 0): number {
  const c = CITIES[cityId] || CITIES[0];
  const t = trafficAt(x, y, cityId);
  return Math.round((1500 * Math.pow(2.2, t * 3) * c.landFactor) / 100) * 100;
}
export const LAND_BUYOUT_MULT = 1.6; // clearing an occupied plot costs 1.6x the land price
