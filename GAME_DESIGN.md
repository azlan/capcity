# CAPCITY — Game Design Document

**Working title:** CAPCITY (provisional)
**Genre:** Real-time business / economic simulation, single-player (PC, mouse + keyboard)
**Inspiration:** The depth of *Capitalism II* — end-to-end supply chains, vertical
integration, R&D, advertising, stock market — rebuilt with modern UX (supply-chain
visualisation, templates, automation) so complexity is readable, not spreadsheet-only.
**Status:** Design first. No code until this document is approved.

---

## 1. Design pillars

1. **Build the whole chain.** Profit compounds when you own farm → factory → store.
2. **The market is the opponent.** Consumers, rival corporations, and the economic
   cycle — not timers or quests — decide who wins.
3. **Information is gameplay.** Reports, unmet-demand research, news, and price
   signals tell the player *what* to do next.
4. **Depth with an off-ramp.** Templates and automation (COO/managers) let a player
   delegate micromanagement instead of quitting from it.
5. **Money must be earned, visibly.** Every dollar traces to cost, price, quality,
   and brand. No magic income.

## 2. Fantasy and goal

You are the newly appointed CEO of a small corporation in a growing city. Turn
starting capital into a diversified conglomerate — or a lean specialist — over years
of real-time play.

- **Win (scenario/sandbox goal):** reach a target net worth / market-cap rank /
  market share in a chosen industry within the time limit.
- **Lose:** bankruptcy (cash below zero after the loan grace period) or a hostile
  takeover.
- **Sandbox:** no forced end; chase rank #1 and a personal fortune.

## 3. Core loop

```
Spot demand → Buy/build supply → Produce → Advertise → Sell → Reinvest
     ↑                                                      ↓
     └──────── market research, stock trading, expansion ──┘
```

Progression phases the loop teaches in order:

| Phase | Player does | Learns |
|---|---|---|
| 1. Trade | Buy finished goods wholesale, open a specialty store | Pricing, location, advertising |
| 2. Manufacture | Build a factory, link input suppliers | Recipes, inventory, capacity |
| 3. Integrate | Add farm/mine/forestry for raw materials | Transport cost, vertical margin |
| 4. Compete | R&D for quality, brand building, price/share wars | Quality vs price vs brand |
| 5. Conglomerate | Second city, media, real estate, stock/M&A | Capital allocation, takeovers |

## 4. Time system

- Real-time, fully pausable; speeds 0× / 1× / 2× / 4×. 1 game day ≈ 2 s at 1×.
- Daily: production, sales, deliveries, stock prices.
- Monthly: wages, rent, loan interest, taxes, staff experience, brand decay,
  financial report (P&L + balance sheet).
- Yearly cycle: seasons shift demand (e.g. drinks in summer, toys in Q4);
  multi-year macro cycle (boom → recession → recovery) that changes consumer
  spending and interest rates.

## 5. The city and locations

- One isometric city map for MVP (3 cities in full version; inter-city shipping
  costs more and brands do not transfer between cities).
- Districts: **Commercial** (high foot traffic, high rent), **Residential**
  (cheap land, low traffic), **Industrial** (factories, noise limits), **Port**
  (cheap importing). Traffic, pedestrians, and cars visualise location quality.
- Location quality affects retail demand and rent. Plots are bought/leased;
  buildings can be sold like any asset.

## 6. Facilities — the building blocks

A facility is a building plus up to **9 operational modules** arranged in a 3×3
grid. Modules are bought individually; the player links them into a flow
(input → processing → output). Premade **templates** (factory layout library)
make a working business a few clicks — a key QoL fix over the genre's history.

Module types:

| Module | Role |
|---|---|
| Purchase / Procurement | Buys inputs from the cheapest/best supplier (own or AI), incl. transport |
| Production | Converts inputs to outputs per recipe; needs labour |
| Sales (retail only) | Puts finished goods on the shelf at a set price |
| Warehouse / Storage | Buffer stock; higher capacity for bulk discounts |
| Advertising unit | Runs campaigns for linked products (media chosen: press/TV/radio) |
| R&D unit | Raises product quality / unlocks better recipes |
| Admin / Training | Trains staff, manages HR for the facility |

Facility types: Farm (crops, livestock), Mine/Quarry, Forestry, Factory,
Wholesale Warehouse / Import Centre, Specialty Store, Supermarket, Department
(Mega)Store, R&D Lab, Media Outlet (newspaper/TV/radio), Real-Estate Office
(apartments/offices/condos), HQ.

**Supply linking:** each module needs a source. Manual linking is taught in the
tutorial; **Auto-Link** (on by default) finds the best available supplier and
re-links automatically when a source runs dry — the single biggest QoL feature.

Each facility is limited to **4 product slots** (a store need not carry only one
product, nor everything).

## 7. Products and recipes (data-driven)

All products, recipes, and prices live in data files (JSON/CSV) so the catalogue
can grow without code changes. Every finished good traces back to primary
resources through intermediate goods.

Example chains (MVP ships 3; graphite = raw, grey = intermediate):

```
WHEAT → Flour ─┬→ Bread, Cakes, Snacks          MILK → Cheese, Yogurt
CATTLE → Beef, Leather ─┬→ Leather goods        TIMBER → Lumber ─┬→ Furniture
COTTON → Fabric → Apparel, Footwear             PAPER (from timber) → Books, Newspapers
IRON ORE → Steel ─┬→ Appliances, Tools, Autos    COPPER → Electronics
CRUDE OIL → Plastic ─┬→ Toys, Packaging          COAL/OIL → Chemicals → Cosmetics, Detergents
```

- **MVP catalogue:** ~24 products across food, timber/furniture, and apparel.
  Full version: 60+ across electronics, autos, cosmetics, pharmaceuticals, media.
- Each recipe: inputs (qty), production time, required machinery type, labour
  skill, base quality, and technology level required.
- Primary resources are **finite** (a mine/oil field depletes) — forcing long-term
  re-sourcing decisions. At least one deposit of each resource always exists.
- Products differ by **elasticity**: necessities (food) price-inelastic, luxuries
  (jewelry, electronics) highly elastic. This drives pricing strategy per category.

## 8. Demand simulation — how sales happen

Per city, per product, per brand, recalculated daily. The player never sees the
formula, but every factor is visible in the product report.

```
Demand ≈ BaseDemand(city pop × income × preference × season × macro cycle)
       × (Quality / MarketAvgQuality)^0.8
       × (ReferencePrice / YourPrice)^elasticity
       × BrandFactor(awareness, loyalty)
       × LocationTraffic
       × ShareFactor (vs rival brands on the same shelf)
```

- **Quality (0–100):** from R&D level, input quality, and worker experience.
  Higher quality wins share and supports premium prices.
- **Brand:** *awareness* builds with advertising and decays ~2%/month without it;
  *loyalty* grows when quality delivered matches price paid. Brand is per
  product, per city.
- **Price:** set per product per store. A stock-out window and daily sales graph
  make mis-pricing obvious within days.
- **Unmet demand is researchable:** the Market Research panel shows city needs
  nobody is serving — the game's way of suggesting the next business.

## 9. Costs, finance, and the stock market

Real accounting, presented simply. Monthly report shows P&L and balance sheet;
cash flow is the survival constraint.

- **Costs:** input purchase + transport (distance matters), wages, rent,
  maintenance, advertising, R&D, loan interest, a simple corporate tax.
- **Loans:** credit limit scales with net worth/collateral; interest rate varies
  with the macro cycle. Debt is the fast path to expansion and the fast path to
  bankruptcy.
- **Stock market:** trade rivals' and your own shares. Share price = asset value
  + earnings expectations, moved by news and results. Issue new shares (dilutes
  you, raises cash), buy back shares, pay dividends.
- **Takeovers:** accumulate >50% of a rival (or offer a merger premium) to absorb
  it — its facilities, brands, and debt become yours. AI corporations can do the
  same to you.
- **Real estate (phase 2):** buy land, build apartments/offices, earn rent;
  values follow city growth.

Example starting numbers (tunable): start cash $7.5M, no debt; specialty store
≈$120k, factory ≈$2.5M + machinery per module, farm ≈$80k + land, mine ≈$300k;
loan limit ≈2× net worth at 6–12% annual.

## 10. People: workers and executives

- **Workers:** experience (0–100) rises with time on the job and paid training;
  productivity ≈ 0.7 + experience/100, and good staff make better-quality output.
  Wages cost more for skilled labour; poaching is possible.
- **Executives (hire/fire):** COO (auto-runs pricing, ordering, linking for their
  facility), CMO (brand/advertising efficiency), CTO (R&D speed/quality). Each
  has skill 1–100 and a salary. Automation is bought with payroll, not free —
  this is the escape hatch from micromanagement.

## 11. Rival corporations (AI)

2–3 AI firms in MVP (up to 7 in custom games), each a simplified CEO loop running
weekly against the same rules and constraints as the player:

1. Review ROI per business; expand winners, fix or sell losers.
2. React to player prices/quality with a delay (undercut, out-advertise, or
   out-innovate — by personality: *price-cutter, innovator, monopolist, trader*).
3. Take loans, issue shares, and — late game — attempt takeovers.

AI has no hidden money printer: same costs, same demand. Difficulty only changes
AI competence/reaction speed and starting advantages.

## 12. Events and the news

A news ticker and report feed narrate the economy: boom/recession turns,
interest-rate changes, supply shortages (a mine floods), consumer trends
("health food demand rising"), rival announcements (new factory, hostile bid),
fires/earthquakes (phase 2, insurable). Events change numbers, never just flavour.

## 13. Modes

- **Tutorial (Entrepreneur):** ~5 guided missions — open a store and price a
  product → advertise → build a factory and link supplies → raise quality with
  R&D → take a loan and expand. Each ends in a small open scenario.
- **Campaign:** scenario goals (reach $X net worth; dominate one industry;
  survive a recession) with set conditions.
- **Sandbox / Custom:** adjust AI count/personality, difficulty (3%–200% scale),
  starting capital, cities, and which products exist (e.g. exclude tobacco).
- Multiplayer is explicitly **out of v1** (the original's netcode is the cautionary
  tale); revisit only after single-player is solid.

## 14. UI/UX requirements (where we beat the classic)

- Top bar always visible: cash, net worth, date, game speed, loan headroom.
- Clicking a facility shows its **supply-chain diagram** (modules, links,
  inventories, bottleneck highlighted), not just a stats table.
- Product browser: search/filter by category, recipe tree view, "who sells this
  and at what margin" one click away.
- Alerts that matter only: stock-out, price below cost, cash-flow danger,
  rival price change. Snoozable, never modal-spam.
- Every list supports keyboard navigation and speed controls from the keyboard.
- Graphs for sales, profit, inventory, and market share per product.

## 15. Art direction

2D isometric, clean and readable over realistic: readable traffic/pedestrian
density as a location signal, buildings visibly upgrade with modules, subtle
day/season tinting. Function over spectacle — the numbers are the show.

## Land economy — competition for plots

Inspired by *Capitalism II*: the city is not empty land. Most plots start occupied, the best-located land is expensive, and expansion is gated by wealth.

- **Map:** 24×18 = 432 plots per city (4× the original 12×9). Foot-traffic formula is parametric in map size; the centre carries the premium.
- **Neutral occupants:** at city creation (and on unlock/migration) most plots are seeded with neutral local buildings (houses/shops/offices/towers), density by district traffic (centre ~85% occupied, high street ~70%, residential ~50%, suburbs ~35%). They are background occupants: plots must be bought out to build.
- **Land prices:** `landPrice = 30000 * 1.9^(4·traffic) * cityLandFactor` (Capital City ×1.0, Portside ×0.85, Hillcrest ×1.35), rounded to $100 — suburbs ~$84k, high street ~$390k, prime centre peaks ~$2.07M (rescaled economy ×10: start $7.5M, win $250M, all prices/costs/loans ×10 so pacing is unchanged). Building on an empty plot charges the land price on top of the building cost; clearing a neutral occupant costs **land × (2 + 4·traffic)** (buyout premium, ~$18M at prime peaks) and removes it.
- **Starting positions:** every company starts small and far out. The player begins owning one free quiet suburban plot (gold-outlined when empty); rivals begin with seeded facilities (flagship store/factory/primary + second store) bought with their entry budgets. Nobody starts in the centre.
- **Owned land:** land paid for is recorded per facility (`landPaid`, included in resale/net-worth value). Selling a building leaves the plot **owned** (gold outline): rebuilding there costs no land price again. Rival-occupied and HQ plots can never be built on.
- **Rival land race:** weekly, rivals earn income from their mapped stores and every ~3 weeks buy another plot (stores take the busiest free plots, factories mid-traffic, primaries quiet ones), mostly inside their industry specialty and sometimes contesting the player's best product. They also pay land/buyout costs and clear neutrals. Capped at 30 facilities per rival per city. Taking over a rival frees its plots.
- **Demand link:** a rival's on-map stores contribute demand weight in that city/product on top of a 25% abstract baseline — holding prime plots therefore also defends market share.
- **Migration:** older saves gain neutrals, a starting plot, per-facility `landPaid` backfill, and rival seeding on load (all via `ensurePhase2State`).
## 16. Scope plan

**Implementation status:** MVP playable. Source is TypeScript under src/ (strict tsc -> dist/), rendered isometrically. **Phase 2 implemented:** electronics/oil-plastics/toys/autos chains, per-product research (Lv1-3), media ownership (daily ad income + brand halo), real estate (rent + appreciation), 3 cities with unlock costs/demand/shipping, stock market with buybacks/issues/dividends and 50% hostile takeovers. **Land competition implemented:** cities are 24x18 (432 plots, 4x the original land); most plots start occupied by neutral local buildings, prime centre land is expensive and must be bought out, every company starts with a cheap out-of-town plot, and rivals race the player for free/prime plots (see "Land economy" below). Phase 3 (disasters/insurance, scenario campaign) remains future work.

**MVP / vertical slice:** 1 city · 3 product chains (~24 products) · farm, mine,
factory, store, warehouse · procurement/production/sales modules · demand,
quality, brand, advertising · workers + 1 executive type (COO) · loans ·
2–3 AI rivals · tutorial (3 missions) · sandbox goal · save/load.

**Phase 2:** more chains (electronics, autos, oil/plastics) · R&D depth ·
media ownership · second/third city + shipping · full stock market & takeovers ·
real estate.

**Phase 3:** events/disasters & insurance · campaign scenarios · more AI
personalities · prestige/endgame goals.

**Implementation order (once approved):** (1) data model for products/recipes,
(2) simulation tick (production, inventory, demand) with no art, (3) map +
facility UI, (4) finance/reports, (5) AI rivals, (6) tutorial, (7) polish/balance.

## 17. Risks to design against

- **Micromanagement fatigue** → templates, auto-link, COO automation, alerts-only.
- **Spreadsheets-as-gameplay** → supply-chain diagram, market research hints,
  visible city reacting to your stores.
- **Runaway leader / dead late game** → macro cycles, resource depletion, rival
  takeovers, escalating goals.
- **Scope explosion** → MVP is one city and three chains; everything else is
  data + phases, not day-one systems.
