export interface Recipe { inputs: Record<string, number>; opCost: number }
export interface Product { id: string; name: string; tier: 'raw' | 'intermediate' | 'finished'; wholesale: number; refPrice: number; demand: number; elasticity: number; baseQuality: number; recipe?: Recipe }
export type BuildKind = 'primary' | 'factory' | 'store' | 'support' | 'media' | 'realestate';
export interface BuildOption { kind: BuildKind; type: string; product: string | null; cost: number; upkeep: number; capacity: number; emoji: string; blurb: string; revenueBase?: number; rentPerDay?: number }
export interface City { id: number; name: string; emoji: string; demand: number; marketFactor: number; shipRate: number; trafficScale: number; rivalFactor: number; unlockCost: number; landFactor: number; blurb: string }
export const PRODUCTS: Product[] = [
  // Food chain
  { id: 'wheat',    name: 'Wheat',    tier: 'raw',          wholesale: 0.70, refPrice: 1.40, demand: 1400, elasticity: 0.5, baseQuality: 62 },
  { id: 'milk',     name: 'Milk',     tier: 'raw',          wholesale: 0.90, refPrice: 1.80, demand: 1100, elasticity: 0.5, baseQuality: 64 },
  { id: 'flour',    name: 'Flour',    tier: 'intermediate', wholesale: 1.30, refPrice: 2.40, demand: 500,  elasticity: 0.7, baseQuality: 60, recipe: { inputs: { wheat: 1.4 }, opCost: 0.25 } },
  { id: 'bread',    name: 'Bread',    tier: 'finished',     wholesale: 2.10, refPrice: 3.80, demand: 2300, elasticity: 0.6, baseQuality: 65, recipe: { inputs: { flour: 0.7 }, opCost: 0.30 } },
  { id: 'cheese',   name: 'Cheese',   tier: 'finished',     wholesale: 4.60, refPrice: 7.80, demand: 750,  elasticity: 0.9, baseQuality: 70, recipe: { inputs: { milk: 1.5 }, opCost: 0.45 } },
  { id: 'cake',     name: 'Cake',     tier: 'finished',     wholesale: 4.00, refPrice: 6.80, demand: 600,  elasticity: 1.0, baseQuality: 72, recipe: { inputs: { flour: 0.6, milk: 0.4 }, opCost: 0.50 } },
  // Timber chain
  { id: 'timber',   name: 'Timber',   tier: 'raw',          wholesale: 1.00, refPrice: 2.00, demand: 700,  elasticity: 0.7, baseQuality: 60 },
  { id: 'lumber',   name: 'Lumber',   tier: 'intermediate', wholesale: 2.80, refPrice: 5.00, demand: 350,  elasticity: 0.8, baseQuality: 62, recipe: { inputs: { timber: 1.5 }, opCost: 0.40 } },
  { id: 'furniture',name: 'Furniture',tier: 'finished',     wholesale: 14.0, refPrice: 24.0, demand: 420,  elasticity: 1.2, baseQuality: 68, recipe: { inputs: { lumber: 2.0 }, opCost: 1.80 } },
  // Apparel chain
  { id: 'cotton',   name: 'Cotton',   tier: 'raw',          wholesale: 1.10, refPrice: 2.20, demand: 700,  elasticity: 0.7, baseQuality: 60 },
  { id: 'fabric',   name: 'Fabric',   tier: 'intermediate', wholesale: 3.00, refPrice: 5.40, demand: 320,  elasticity: 0.9, baseQuality: 63, recipe: { inputs: { cotton: 1.7 }, opCost: 0.55 } },
  { id: 'apparel',  name: 'Apparel',  tier: 'finished',     wholesale: 11.0, refPrice: 19.0, demand: 520,  elasticity: 1.3, baseQuality: 66, recipe: { inputs: { fabric: 1.8 }, opCost: 1.40 } },
  // Metal chain
  { id: 'iron',     name: 'Iron Ore', tier: 'raw',          wholesale: 1.20, refPrice: 2.40, demand: 600,  elasticity: 0.8, baseQuality: 60 },
  { id: 'steel',    name: 'Steel',    tier: 'intermediate', wholesale: 3.80, refPrice: 6.80, demand: 300,  elasticity: 0.9, baseQuality: 65, recipe: { inputs: { iron: 2.0 }, opCost: 0.60 } },
  { id: 'tools',    name: 'Tools',    tier: 'finished',     wholesale: 10.0, refPrice: 17.0, demand: 380,  elasticity: 1.1, baseQuality: 66, recipe: { inputs: { steel: 1.4 }, opCost: 1.20 } },
  { id: 'copper',   name: 'Copper Ore', tier: 'raw',        wholesale: 1.30, refPrice: 2.60, demand: 650,  elasticity: 0.8, baseQuality: 60 },
  { id: 'crude',    name: 'Crude Oil', tier: 'raw',         wholesale: 1.50, refPrice: 3.00, demand: 550,  elasticity: 0.8, baseQuality: 58 },
  { id: 'plastic',  name: 'Plastic',   tier: 'intermediate', wholesale: 4.20, refPrice: 7.50, demand: 300,  elasticity: 0.9, baseQuality: 62, recipe: { inputs: { crude: 1.8 }, opCost: 0.70 } },
  { id: 'circuit',  name: 'Circuit Boards', tier: 'intermediate', wholesale: 4.00, refPrice: 7.20, demand: 280, elasticity: 1.0, baseQuality: 64, recipe: { inputs: { copper: 1.6 }, opCost: 0.55 } },
  { id: 'electronics', name: 'Electronics', tier: 'finished', wholesale: 16.0, refPrice: 27.0, demand: 330, elasticity: 1.4, baseQuality: 70, recipe: { inputs: { circuit: 1.2, plastic: 0.5 }, opCost: 2.00 } },
  { id: 'toys',     name: 'Toys',      tier: 'finished',    wholesale: 8.00, refPrice: 14.0, demand: 420,  elasticity: 1.2, baseQuality: 66, recipe: { inputs: { plastic: 1.3 }, opCost: 1.10 } },
  { id: 'autos',    name: 'Autos',     tier: 'finished',    wholesale: 55.0, refPrice: 94.0, demand: 150,  elasticity: 1.3, baseQuality: 72, recipe: { inputs: { steel: 1.4, plastic: 0.9, circuit: 0.7 }, opCost: 7.00 } },
];
export const P: Record<string, Product> = {}; PRODUCTS.forEach(p => { P[p.id] = p; });

// ---------- Data: buildable facility options ----------
// kind drives behaviour: primary (extract raw) | factory (recipe) | store | support
export const BUILD_OPTIONS: BuildOption[] = [
  { kind: 'primary', type: 'Farm',     product: 'wheat',  cost: 24000, upkeep: 110, capacity: 430, emoji: '🌾', blurb: 'Grows wheat. Seasonal!' },
  { kind: 'primary', type: 'Dairy',    product: 'milk',   cost: 30000, upkeep: 140, capacity: 420, emoji: '🐄', blurb: 'Fresh milk every day.' },
  { kind: 'primary', type: 'Cotton Farm', product: 'cotton', cost: 24000, upkeep: 110, capacity: 460, emoji: '☁️', blurb: 'Cotton for fabric.' },
  { kind: 'primary', type: 'Forestry', product: 'timber', cost: 28000, upkeep: 150, capacity: 380, emoji: '🌲', blurb: 'Timber from the woods.' },
  { kind: 'primary', type: 'Mine',     product: 'iron',   cost: 42000, upkeep: 230, capacity: 300, emoji: '⛏️', blurb: 'Iron ore. Finite! 30k reserve.' },
  { kind: 'primary', type: 'Mine',     product: 'copper', cost: 48000, upkeep: 250, capacity: 260, emoji: '🟠', blurb: 'Copper ore for electronics. Finite!' },
  { kind: 'primary', type: 'Oil Well', product: 'crude',  cost: 65000, upkeep: 340, capacity: 220, emoji: '🛢️', blurb: 'Crude oil for plastics. Finite reserve!' },
  { kind: 'factory', type: 'Factory',  product: 'flour',  cost: 42000, upkeep: 200, capacity: 300, emoji: '🏭', blurb: 'Wheat → Flour' },
  { kind: 'factory', type: 'Bakery',   product: 'bread',  cost: 46000, upkeep: 210, capacity: 380, emoji: '🍞', blurb: 'Flour → Bread' },
  { kind: 'factory', type: 'Creamery', product: 'cheese', cost: 52000, upkeep: 230, capacity: 150, emoji: '🧀', blurb: 'Milk → Cheese' },
  { kind: 'factory', type: 'Bakery',   product: 'cake',   cost: 50000, upkeep: 220, capacity: 140, emoji: '🎂', blurb: 'Flour + Milk → Cake' },
  { kind: 'factory', type: 'Sawmill',  product: 'lumber', cost: 44000, upkeep: 210, capacity: 200, emoji: '🪚', blurb: 'Timber → Lumber' },
  { kind: 'factory', type: 'Factory',  product: 'furniture', cost: 64000, upkeep: 320, capacity: 90, emoji: '🛋️', blurb: 'Lumber → Furniture' },
  { kind: 'factory', type: 'Textile Mill', product: 'fabric', cost: 46000, upkeep: 220, capacity: 180, emoji: '🧵', blurb: 'Cotton → Fabric' },
  { kind: 'factory', type: 'Factory',  product: 'apparel', cost: 60000, upkeep: 300, capacity: 120, emoji: '👕', blurb: 'Fabric → Apparel' },
  { kind: 'factory', type: 'Steelworks', product: 'steel', cost: 58000, upkeep: 300, capacity: 160, emoji: '🔥', blurb: 'Iron Ore → Steel' },
  { kind: 'factory', type: 'Factory',  product: 'tools',  cost: 56000, upkeep: 280, capacity: 130, emoji: '🔧', blurb: 'Steel → Tools' },
  { kind: 'factory', type: 'Chemical Plant', product: 'plastic', cost: 58000, upkeep: 300, capacity: 170, emoji: '🧪', blurb: 'Crude Oil → Plastic' },
  { kind: 'factory', type: 'Electronics Plant', product: 'circuit', cost: 56000, upkeep: 280, capacity: 190, emoji: '🔌', blurb: 'Copper → Circuit Boards' },
  { kind: 'factory', type: 'Factory',  product: 'electronics', cost: 75000, upkeep: 420, capacity: 110, emoji: '📺', blurb: 'Circuits + Plastic → Electronics' },
  { kind: 'factory', type: 'Toy Factory', product: 'toys', cost: 52000, upkeep: 260, capacity: 160, emoji: '🧸', blurb: 'Plastic → Toys. Big holiday sales!' },
  { kind: 'factory', type: 'Auto Plant', product: 'autos', cost: 130000, upkeep: 650, capacity: 45, emoji: '🚗', blurb: 'Steel + Plastic + Circuits → Autos. The flagship!' },
  { kind: 'store',   type: 'Store',    product: 'bread',  cost: 34000, upkeep: 160, capacity: 760, emoji: '🏪', blurb: 'Sells Bread. Put in busy areas!' },
  { kind: 'store',   type: 'Store',    product: 'cheese', cost: 38000, upkeep: 180, capacity: 340, emoji: '🧀', blurb: 'Sells Cheese.' },
  { kind: 'store',   type: 'Store',    product: 'cake',   cost: 38000, upkeep: 180, capacity: 320, emoji: '🍰', blurb: 'Sells Cake.' },
  { kind: 'store',   type: 'Store',    product: 'furniture', cost: 48000, upkeep: 240, capacity: 220, emoji: '🛋️', blurb: 'Sells Furniture.' },
  { kind: 'store',   type: 'Store',    product: 'apparel', cost: 44000, upkeep: 220, capacity: 300, emoji: '👕', blurb: 'Sells Apparel.' },
  { kind: 'store',   type: 'Store',    product: 'tools',  cost: 44000, upkeep: 220, capacity: 280, emoji: '🔧', blurb: 'Sells Tools.' },
  { kind: 'store',   type: 'Store',    product: 'electronics', cost: 60000, upkeep: 320, capacity: 240, emoji: '📺', blurb: 'Sells Electronics. High margin, fickle shoppers.' },
  { kind: 'store',   type: 'Showroom', product: 'autos',  cost: 95000, upkeep: 520, capacity: 80, emoji: '🚗', blurb: 'Sells Autos. Huge tickets — needs a rich city!' },
  { kind: 'store',   type: 'Store',    product: 'toys',   cost: 45000, upkeep: 230, capacity: 330, emoji: '🧸', blurb: 'Sells Toys. Explodes before holidays.' },
];
export const SUPPORT_OPTIONS: BuildOption[] = [
  { kind: 'support', type: 'R&D Lab',      product: null, cost: 70000, upkeep: 420, capacity: 0, emoji: '🔬', blurb: '+Quality for ALL your factories. Stacks!' },
  { kind: 'support', type: 'Ad Agency',    product: null, cost: 60000, upkeep: 380, capacity: 0, emoji: '📢', blurb: '+Brand awareness for ALL products. Stacks!' },
];

export const MEDIA_OPTIONS: BuildOption[] = [
  { kind: 'media', type: 'Newspaper', product: null, cost: 45000, upkeep: 220, capacity: 12000, revenueBase: 95, emoji: '📰', blurb: 'Earns ad revenue daily + boosts ALL your brands.' },
  { kind: 'media', type: 'Radio Station', product: null, cost: 60000, upkeep: 300, capacity: 30000, revenueBase: 150, emoji: '📻', blurb: 'More reach, more ad income, stronger brand halo.' },
  { kind: 'media', type: 'TV Station', product: null, cost: 95000, upkeep: 520, capacity: 80000, revenueBase: 270, emoji: '📺', blurb: 'The big one: top ad income, huge brand boost.' },
];
export const REALESTATE_OPTIONS: BuildOption[] = [
  { kind: 'realestate', type: 'Apartment Building', product: null, cost: 55000, upkeep: 160, capacity: 32, rentPerDay: 19, emoji: '🏢', blurb: 'Collect rent daily. Centre plots pay best.' },
  { kind: 'realestate', type: 'Office Building', product: null, cost: 78000, upkeep: 260, capacity: 24, rentPerDay: 34, emoji: '🏦', blurb: 'Premium business rent in busy districts.' },
  { kind: 'realestate', type: 'Condo Development', product: null, cost: 95000, upkeep: 300, capacity: 16, rentPerDay: 56, emoji: '🏡', blurb: 'Luxury units. Appreciates as the city grows.' },
];
export const ALL_BUILD = BUILD_OPTIONS.concat(SUPPORT_OPTIONS, MEDIA_OPTIONS, REALESTATE_OPTIONS);

// ---------- Cities (Phase 2) ----------
export const CITIES: City[] = [
  { id: 0, name: 'Capital City', emoji: '🌆', demand: 1.00, marketFactor: 1.00, shipRate: 0.00, trafficScale: 1.00, rivalFactor: 1.00, unlockCost: 0, landFactor: 1.0, blurb: 'Your home city. Full-strength rivals.' },
  { id: 1, name: 'Portside', emoji: '⚓', demand: 0.90, marketFactor: 0.85, shipRate: 0.06, trafficScale: 0.95, rivalFactor: 0.65, unlockCost: 150000, landFactor: 0.85, blurb: 'Cheap imports (market -15%), weaker rivals, 6% shipping.' },
  { id: 2, name: 'Hillcrest', emoji: '🌄', demand: 1.25, marketFactor: 1.10, shipRate: 0.12, trafficScale: 1.03, rivalFactor: 0.85, unlockCost: 300000, landFactor: 1.35, blurb: 'Rich shoppers (+25% demand), pricey imports, 12% shipping.' },
];
export const RESERVABLE: Record<string, number> = { iron: 30000, copper: 22000, crude: 26000 };

export interface Industry { label: string; emoji: string; products: string[] }
export const INDUSTRIES: Record<string, Industry> = {
  food: { label: 'Food', emoji: '🍞', products: ['bread', 'cheese', 'cake'] },
  wood: { label: 'Wood & Furniture', emoji: '🪑', products: ['furniture'] },
  apparel: { label: 'Apparel', emoji: '👕', products: ['apparel'] },
  metal: { label: 'Metal & Autos', emoji: '🚗', products: ['tools', 'autos'] },
  electronics: { label: 'Electronics', emoji: '📺', products: ['electronics'] },
  toys: { label: 'Toys & Plastics', emoji: '🧸', products: ['toys'] },
};
export const UPGRADES: Record<string, { name: string; desc: string; baseCost: number; costMult: number; max: number }> = {
  capacity:   { name: 'Capacity', desc: '+35% output / sales throughput', baseCost: 16000, costMult: 1.8, max: 5 },
  quality:    { name: 'Quality (R&D)', desc: '+9 quality for what this makes/sells', baseCost: 18000, costMult: 1.9, max: 5 },
  advertising:{ name: 'Advertising', desc: 'Builds brand awareness (daily cost)', baseCost: 12000, costMult: 1.8, max: 5 },
  automation: { name: 'Automation (COO)', desc: '+8% efficiency, auto price nudge', baseCost: 20000, costMult: 2.0, max: 3 },
};

export const WIN_NET_WORTH = 5000000;
export const LOAN_AMOUNT = 250000, LOAN_RATE = 0.09; // annual
