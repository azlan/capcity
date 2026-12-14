export interface Recipe { inputs: Record<string, number>; opCost: number }
export interface Product { id: string; name: string; tier: 'raw' | 'intermediate' | 'finished'; wholesale: number; refPrice: number; demand: number; elasticity: number; baseQuality: number; recipe?: Recipe }
export type BuildKind = 'primary' | 'factory' | 'store' | 'support' | 'media' | 'realestate';
export interface BuildOption { kind: BuildKind; type: string; product: string | null; cost: number; upkeep: number; capacity: number; emoji: string; blurb: string; revenueBase?: number; rentPerDay?: number }
export interface City { id: number; name: string; emoji: string; demand: number; marketFactor: number; shipRate: number; trafficScale: number; rivalFactor: number; unlockCost: number; landFactor: number; blurb: string }
export const PRODUCTS: Product[] = [
  // Food chain
  { id: 'wheat',    name: 'Wheat',    tier: 'raw',          wholesale: 7, refPrice: 14, demand: 1400, elasticity: 0.5, baseQuality: 62 },
  { id: 'milk',     name: 'Milk',     tier: 'raw',          wholesale: 9, refPrice: 18, demand: 1100, elasticity: 0.5, baseQuality: 64 },
  { id: 'flour',    name: 'Flour',    tier: 'intermediate', wholesale: 13, refPrice: 24, demand: 500,  elasticity: 0.7, baseQuality: 60, recipe: { inputs: { wheat: 1.4 }, opCost: 2.5 } },
  { id: 'bread',    name: 'Bread',    tier: 'finished',     wholesale: 26, refPrice: 38, demand: 3450, elasticity: 0.6, baseQuality: 65, recipe: { inputs: { flour: 0.7 }, opCost: 3 } },
  { id: 'cheese',   name: 'Cheese',   tier: 'finished',     wholesale: 53, refPrice: 78, demand: 1125,  elasticity: 0.9, baseQuality: 70, recipe: { inputs: { milk: 1.5 }, opCost: 4.5 } },
  { id: 'cake',     name: 'Cake',     tier: 'finished',     wholesale: 58, refPrice: 85, demand: 900,  elasticity: 1.0, baseQuality: 72, recipe: { inputs: { flour: 0.6, milk: 0.4 }, opCost: 5 } },
  // Timber chain
  { id: 'timber',   name: 'Timber',   tier: 'raw',          wholesale: 10, refPrice: 20, demand: 700,  elasticity: 0.7, baseQuality: 60 },
  { id: 'lumber',   name: 'Lumber',   tier: 'intermediate', wholesale: 28, refPrice: 50, demand: 350,  elasticity: 0.8, baseQuality: 62, recipe: { inputs: { timber: 1.5 }, opCost: 4 } },
  { id: 'furniture',name: 'Furniture',tier: 'finished',     wholesale: 163, refPrice: 240, demand: 630,  elasticity: 1.2, baseQuality: 68, recipe: { inputs: { lumber: 2.0 }, opCost: 18 } },
  // Apparel chain
  { id: 'cotton',   name: 'Cotton',   tier: 'raw',          wholesale: 11, refPrice: 22, demand: 700,  elasticity: 0.7, baseQuality: 60 },
  { id: 'fabric',   name: 'Fabric',   tier: 'intermediate', wholesale: 30, refPrice: 54, demand: 320,  elasticity: 0.9, baseQuality: 63, recipe: { inputs: { cotton: 1.7 }, opCost: 5.5 } },
  { id: 'apparel',  name: 'Apparel',  tier: 'finished',     wholesale: 129, refPrice: 190, demand: 780,  elasticity: 1.3, baseQuality: 66, recipe: { inputs: { fabric: 1.8 }, opCost: 14 } },
  // Metal chain
  { id: 'iron',     name: 'Iron Ore', tier: 'raw',          wholesale: 12, refPrice: 24, demand: 600,  elasticity: 0.8, baseQuality: 60 },
  { id: 'steel',    name: 'Steel',    tier: 'intermediate', wholesale: 38, refPrice: 68, demand: 300,  elasticity: 0.9, baseQuality: 65, recipe: { inputs: { iron: 2.0 }, opCost: 6 } },
  { id: 'tools',    name: 'Tools',    tier: 'finished',     wholesale: 150, refPrice: 220, demand: 570,  elasticity: 1.1, baseQuality: 66, recipe: { inputs: { steel: 1.4 }, opCost: 12 } },
  { id: 'copper',   name: 'Copper Ore', tier: 'raw',        wholesale: 13, refPrice: 26, demand: 650,  elasticity: 0.8, baseQuality: 60 },
  { id: 'crude',    name: 'Crude Oil', tier: 'raw',         wholesale: 15, refPrice: 30, demand: 550,  elasticity: 0.8, baseQuality: 58 },
  { id: 'plastic',  name: 'Plastic',   tier: 'intermediate', wholesale: 42, refPrice: 75, demand: 300,  elasticity: 0.9, baseQuality: 62, recipe: { inputs: { crude: 1.8 }, opCost: 7 } },
  { id: 'circuit',  name: 'Circuit Boards', tier: 'intermediate', wholesale: 40, refPrice: 72, demand: 280, elasticity: 1.0, baseQuality: 64, recipe: { inputs: { copper: 1.6 }, opCost: 5.5 } },
  { id: 'electronics', name: 'Electronics', tier: 'finished', wholesale: 231, refPrice: 340, demand: 495, elasticity: 1.4, baseQuality: 70, recipe: { inputs: { circuit: 1.2, plastic: 0.5 }, opCost: 20 } },
  { id: 'toys',     name: 'Toys',      tier: 'finished',    wholesale: 143, refPrice: 210, demand: 630,  elasticity: 1.2, baseQuality: 66, recipe: { inputs: { plastic: 1.3 }, opCost: 11 } },
  { id: 'autos',    name: 'Autos',     tier: 'finished',    wholesale: 918, refPrice: 1350, demand: 225,  elasticity: 1.3, baseQuality: 72, recipe: { inputs: { steel: 1.4, plastic: 0.9, circuit: 0.7 }, opCost: 70 } },
];
export const P: Record<string, Product> = {}; PRODUCTS.forEach(p => { P[p.id] = p; });

// ---------- Data: buildable facility options ----------
// kind drives behaviour: primary (extract raw) | factory (recipe) | store | support
export const BUILD_OPTIONS: BuildOption[] = [
  { kind: 'primary', type: 'Farm',     product: 'wheat',  cost: 240000, upkeep: 1100, capacity: 774, emoji: '🌾', blurb: 'Grows wheat. Seasonal!' },
  { kind: 'primary', type: 'Dairy',    product: 'milk',   cost: 300000, upkeep: 1400, capacity: 756, emoji: '🐄', blurb: 'Fresh milk every day.' },
  { kind: 'primary', type: 'Cotton Farm', product: 'cotton', cost: 240000, upkeep: 1100, capacity: 828, emoji: '☁️', blurb: 'Cotton for fabric.' },
  { kind: 'primary', type: 'Forestry', product: 'timber', cost: 280000, upkeep: 1500, capacity: 684, emoji: '🌲', blurb: 'Timber from the woods.' },
  { kind: 'primary', type: 'Mine',     product: 'iron',   cost: 420000, upkeep: 2300, capacity: 540, emoji: '⛏️', blurb: 'Iron ore. Finite! 30k reserve.' },
  { kind: 'primary', type: 'Mine',     product: 'copper', cost: 480000, upkeep: 2500, capacity: 468, emoji: '🟠', blurb: 'Copper ore for electronics. Finite!' },
  { kind: 'primary', type: 'Oil Well', product: 'crude',  cost: 650000, upkeep: 3400, capacity: 396, emoji: '🛢️', blurb: 'Crude oil for plastics. Finite reserve!' },
  { kind: 'factory', type: 'Factory',  product: 'flour',  cost: 420000, upkeep: 2000, capacity: 600, emoji: '🏭', blurb: 'Wheat → Flour' },
  { kind: 'factory', type: 'Bakery',   product: 'bread',  cost: 460000, upkeep: 2100, capacity: 760, emoji: '🍞', blurb: 'Flour → Bread' },
  { kind: 'factory', type: 'Creamery', product: 'cheese', cost: 520000, upkeep: 2300, capacity: 300, emoji: '🧀', blurb: 'Milk → Cheese' },
  { kind: 'factory', type: 'Bakery',   product: 'cake',   cost: 500000, upkeep: 2200, capacity: 280, emoji: '🎂', blurb: 'Flour + Milk → Cake' },
  { kind: 'factory', type: 'Sawmill',  product: 'lumber', cost: 440000, upkeep: 2100, capacity: 400, emoji: '🪚', blurb: 'Timber → Lumber' },
  { kind: 'factory', type: 'Factory',  product: 'furniture', cost: 640000, upkeep: 3200, capacity: 180, emoji: '🛋️', blurb: 'Lumber → Furniture' },
  { kind: 'factory', type: 'Textile Mill', product: 'fabric', cost: 460000, upkeep: 2200, capacity: 360, emoji: '🧵', blurb: 'Cotton → Fabric' },
  { kind: 'factory', type: 'Factory',  product: 'apparel', cost: 600000, upkeep: 3000, capacity: 240, emoji: '👕', blurb: 'Fabric → Apparel' },
  { kind: 'factory', type: 'Steelworks', product: 'steel', cost: 580000, upkeep: 3000, capacity: 320, emoji: '🔥', blurb: 'Iron Ore → Steel' },
  { kind: 'factory', type: 'Factory',  product: 'tools',  cost: 560000, upkeep: 2800, capacity: 260, emoji: '🔧', blurb: 'Steel → Tools' },
  { kind: 'factory', type: 'Chemical Plant', product: 'plastic', cost: 580000, upkeep: 3000, capacity: 340, emoji: '🧪', blurb: 'Crude Oil → Plastic' },
  { kind: 'factory', type: 'Electronics Plant', product: 'circuit', cost: 560000, upkeep: 2800, capacity: 380, emoji: '🔌', blurb: 'Copper → Circuit Boards' },
  { kind: 'factory', type: 'Factory',  product: 'electronics', cost: 750000, upkeep: 4200, capacity: 220, emoji: '📺', blurb: 'Circuits + Plastic → Electronics' },
  { kind: 'factory', type: 'Toy Factory', product: 'toys', cost: 520000, upkeep: 2600, capacity: 320, emoji: '🧸', blurb: 'Plastic → Toys. Big holiday sales!' },
  { kind: 'factory', type: 'Auto Plant', product: 'autos', cost: 1300000, upkeep: 6500, capacity: 90, emoji: '🚗', blurb: 'Steel + Plastic + Circuits → Autos. The flagship!' },
  { kind: 'store',   type: 'Store',    product: 'bread',  cost: 340000, upkeep: 1600, capacity: 760, emoji: '🏪', blurb: 'Sells Bread. Put in busy areas!' },
  { kind: 'store',   type: 'Store',    product: 'cheese', cost: 380000, upkeep: 1800, capacity: 340, emoji: '🧀', blurb: 'Sells Cheese.' },
  { kind: 'store',   type: 'Store',    product: 'cake',   cost: 380000, upkeep: 1800, capacity: 320, emoji: '🍰', blurb: 'Sells Cake.' },
  { kind: 'store',   type: 'Store',    product: 'furniture', cost: 480000, upkeep: 2400, capacity: 220, emoji: '🛋️', blurb: 'Sells Furniture.' },
  { kind: 'store',   type: 'Store',    product: 'apparel', cost: 440000, upkeep: 2200, capacity: 300, emoji: '👕', blurb: 'Sells Apparel.' },
  { kind: 'store',   type: 'Store',    product: 'tools',  cost: 440000, upkeep: 2200, capacity: 280, emoji: '🔧', blurb: 'Sells Tools.' },
  { kind: 'store',   type: 'Store',    product: 'electronics', cost: 600000, upkeep: 3200, capacity: 240, emoji: '📺', blurb: 'Sells Electronics. High margin, fickle shoppers.' },
  { kind: 'store',   type: 'Showroom', product: 'autos',  cost: 950000, upkeep: 5200, capacity: 160, emoji: '🚗', blurb: 'Sells Autos. Huge tickets — needs a rich city!' },
  { kind: 'store',   type: 'Store',    product: 'toys',   cost: 450000, upkeep: 2300, capacity: 330, emoji: '🧸', blurb: 'Sells Toys. Explodes before holidays.' },
];
export const SUPPORT_OPTIONS: BuildOption[] = [
  { kind: 'support', type: 'R&D Lab',      product: null, cost: 700000, upkeep: 4200, capacity: 0, emoji: '🔬', blurb: '+Quality for ALL your factories. Stacks!' },
  { kind: 'support', type: 'Ad Agency',    product: null, cost: 600000, upkeep: 3800, capacity: 0, emoji: '📢', blurb: '+Brand awareness for ALL products. Stacks!' },
];

export const MEDIA_OPTIONS: BuildOption[] = [
  { kind: 'media', type: 'Newspaper', product: null, cost: 450000, upkeep: 2200, capacity: 12000, revenueBase: 950, emoji: '📰', blurb: 'Earns ad revenue daily + boosts ALL your brands.' },
  { kind: 'media', type: 'Radio Station', product: null, cost: 600000, upkeep: 3000, capacity: 30000, revenueBase: 1500, emoji: '📻', blurb: 'More reach, more ad income, stronger brand halo.' },
  { kind: 'media', type: 'TV Station', product: null, cost: 950000, upkeep: 5200, capacity: 80000, revenueBase: 2700, emoji: '📺', blurb: 'The big one: top ad income, huge brand boost.' },
];
export const REALESTATE_OPTIONS: BuildOption[] = [
  { kind: 'realestate', type: 'Apartment Building', product: null, cost: 550000, upkeep: 1600, capacity: 32, rentPerDay: 190, emoji: '🏢', blurb: 'Collect rent daily. Centre plots pay best.' },
  { kind: 'realestate', type: 'Office Building', product: null, cost: 780000, upkeep: 2600, capacity: 24, rentPerDay: 340, emoji: '🏦', blurb: 'Premium business rent in busy districts.' },
  { kind: 'realestate', type: 'Condo Development', product: null, cost: 950000, upkeep: 3000, capacity: 16, rentPerDay: 560, emoji: '🏡', blurb: 'Luxury units. Appreciates as the city grows.' },
];
export const ALL_BUILD = BUILD_OPTIONS.concat(SUPPORT_OPTIONS, MEDIA_OPTIONS, REALESTATE_OPTIONS);

// ---------- Cities (Phase 2) ----------
export const CITIES: City[] = [
  { id: 0, name: 'Capital City', emoji: '🌆', demand: 1.00, marketFactor: 1.00, shipRate: 0.00, trafficScale: 1.00, rivalFactor: 1.00, unlockCost: 0, landFactor: 1.0, blurb: 'Your home city. Full-strength rivals.' },
  { id: 1, name: 'Portside', emoji: '⚓', demand: 0.90, marketFactor: 0.85, shipRate: 0.06, trafficScale: 0.95, rivalFactor: 0.65, unlockCost: 1500000, landFactor: 0.85, blurb: 'Cheap imports (market -15%), weaker rivals, 6% shipping.' },
  { id: 2, name: 'Hillcrest', emoji: '🌄', demand: 1.25, marketFactor: 1.10, shipRate: 0.12, trafficScale: 1.03, rivalFactor: 0.85, unlockCost: 3000000, landFactor: 1.35, blurb: 'Rich shoppers (+25% demand), pricey imports, 12% shipping.' },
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
  capacity:   { name: 'Capacity', desc: '+35% output / sales throughput', baseCost: 160000, costMult: 1.8, max: 5 },
  quality:    { name: 'Quality (R&D)', desc: '+9 quality for what this makes/sells', baseCost: 180000, costMult: 1.9, max: 5 },
  advertising:{ name: 'Advertising', desc: 'Builds brand awareness (daily cost)', baseCost: 120000, costMult: 1.8, max: 5 },
  automation: { name: 'Automation (COO)', desc: '+8% efficiency, auto price nudge', baseCost: 200000, costMult: 2.0, max: 3 },
};

export const WIN_NET_WORTH = 250000000;
export const LOAN_AMOUNT = 2500000, LOAN_RATE = 0.09; // annual
