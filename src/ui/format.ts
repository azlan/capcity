export const $ = (id: string): any => document.getElementById(id);
export const fmt$ = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString();
export const fmtPrice = (n: number) => '$' + Number(n).toFixed(2);
export const fmtStock = (n: number) => Math.abs(n) < 100 ? fmtPrice(n) : fmt$(n);
/** Compact money for tight rows/cards: $364K, $2.60M, $16.35M. */
export const fmtCompact = (n: number) => {
  const a = Math.abs(n), sign = n < 0 ? '-' : '';
  if (a >= 1000000) return sign + '$' + (a / 1000000).toFixed(a >= 10000000 ? 2 : 2) + 'M';
  if (a >= 1000) return sign + '$' + Math.round(a / 1000) + 'K';
  return fmt$(n);
};
export const fmt = (n: number) => Math.round(n).toLocaleString();
export const PROD_EMOJI = { wheat: '🌾', milk: '🥛', flour: '🫙', bread: '🍞', cheese: '🧀', cake: '🎂', timber: '🪵', lumber: '🪚', furniture: '🛋️', cotton: '☁️', fabric: '🧵', apparel: '👕', iron: '⛏️', steel: '🔥', tools: '🔧', copper: '🟠', crude: '🛢️', plastic: '🧪', circuit: '🔌', electronics: '📺', toys: '🧸', autos: '🚗' };
export const KIND_COLOR = { primary: '#7fb069', factory: '#f0a04b', store: '#5b8eeb', support: '#9b7ede', media: '#e56399', realestate: '#2a9d8f' };
