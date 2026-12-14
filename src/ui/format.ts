export const $ = (id: string): any => document.getElementById(id);
export const fmt$ = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString();
export const fmtPrice = (n: number) => '$' + Number(n).toFixed(2);
export const fmtStock = (n: number) => Math.abs(n) < 100 ? fmtPrice(n) : fmt$(n);
export const fmt = (n: number) => Math.round(n).toLocaleString();
export const PROD_EMOJI = { wheat: '🌾', milk: '🥛', flour: '🫙', bread: '🍞', cheese: '🧀', cake: '🎂', timber: '🪵', lumber: '🪚', furniture: '🛋️', cotton: '☁️', fabric: '🧵', apparel: '👕', iron: '⛏️', steel: '🔥', tools: '🔧', copper: '🟠', crude: '🛢️', plastic: '🧪', circuit: '🔌', electronics: '📺', toys: '🧸', autos: '🚗' };
export const KIND_COLOR = { primary: '#7fb069', factory: '#f0a04b', store: '#5b8eeb', support: '#9b7ede', media: '#e56399', realestate: '#2a9d8f' };
