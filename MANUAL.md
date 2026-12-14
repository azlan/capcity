# CAPCITY — Manual

A business-empire tycoon. Build supply chains, outsell rival corporations, and grow your company to **$250M net worth**. Go bankrupt (cash below −$500k) and it's game over (with a bailout option).

> In-game shortcut version: click **❓ Help** in the top bar.

---

## Running the game

```bash
npm run build                              # compile TypeScript -> dist/
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://localhost:8000 (it must be served over http — ES modules don't load from `file://` in Chrome). Demo links: `?quick=1` auto-builds a Bread chain, `?showcase=1` builds one of every building type.

---

## Controls

| Input | Action |
|---|---|
| Left-click a building | Select it and open its management panel |
| Left-click an empty plot | See that plot's district and foot traffic |
| Pick a card in **Build**, then left-click a plot | Build there (ghost preview shows on hover) |
| **Right-click** or **Esc** while placing | Cancel placing |
| **Right-click** or **Esc** when nothing is being placed | Deselect the current building/plot |
| Hover a plot while placing | See its land price, buyout cost and build verdict in the sidebar |
| **Mouse wheel** / **+ −** buttons | Zoom to pointer / centre (max 400%) |
| Drag the map | Pan the camera |
| **🎯 Go** (My Buildings list) | Jump to that building at 400% zoom, select it, and scroll to its panel |
| **👁 Mine only** (zoom dock) | Hide rivals' buildings |
| **🧭 Jump to** buttons / **🏢 Buildings** | Scroll the sidebar to that section / your building list |
| **Space** | Pause / resume |
| **0 / 1 / 2 / 3** | Game speed (0 = pause, 3 = fastest) |
| Price slider (in a store's panel) | Set that store's selling price |

## Goal & quests

- **Win:** reach **$5,000,000 net worth** (cash + buildings + inventory − debt).
- **Lose:** cash drops below −$500,000 (bankruptcy — the end modal offers a bailout back to $0).
- The **🎯 Next goal** card (top of the sidebar) tracks quest milestones — each pays a cash reward. After winning you can keep playing in sandbox mode.

## Buildings & supply chains

Everything is a chain: **primary producers → factories → stores**.

| Chain | Path |
|---|---|
| Food | Wheat → Flour → Bread, Cake · Milk → Cheese |
| Timber | Timber → Lumber → Furniture |
| Apparel | Cotton → Fabric → Apparel |
| Metal | Iron Ore → Steel → Tools (and Autos) |
| Electronics | Copper → Circuit Boards + Plastic → Electronics |
| Oil | Crude Oil → Plastic → Toys, Electronics, Autos |
| Autos | Steel + Plastic + Circuit Boards → Autos (flagship) |

- **Warehouses are automatic** — your company has one shared inventory pool. Factories pull inputs from it first, then buy on the wholesale market if *Buy from market* is enabled (untick it for strict self-sufficiency).
- **Vertical integration wins:** a store supplied by your own factory/farm keeps far more margin than one buying wholesale. Watch the "Bought on market" line in a factory panel — that's money leaking out.
- **Location matters for stores only.** Centre/high-street plots have foot-traffic multipliers up to ×1.6; suburbs are weak for shops. Farms, factories and mines produce the same anywhere — put them on cheap quiet plots and save the centre for stores.
- **Land isn't free.** Most plots start occupied by local houses/shops/offices, and land is priced by foot traffic: a suburban plot costs a few thousand, a prime centre plot ~$2M. Building charges building + land; clearing an occupied plot costs up to ~9× the land price at prime plots as a buyout. You start owning one free suburban plot (gold outline when empty) — selling a building leaves the land yours, so rebuilding there is free. Hover a plot while placing to see its land price and the total cost before you commit.
- **Rivals race you for land.** Rival companies own buildings on the map (their colour + roof logo) and buy more plots every few weeks — centre stores go fast, so grab prime plots early when you can afford them as a foothold, then upgrade in place.
- **Primary resources are finite per site:** each Mine / Oil Well holds a fixed reserve (iron 30k, copper 22k, crude 26k). When it depletes, sell it and build a new one elsewhere — every new mine starts with a fresh reserve. Wheat/cotton farms are seasonal; mines/oil are steady.

## Pricing, quality & brand

Daily sales per store depend on:

- **Price** vs. the reference price shown in the panel (cheaper = more share, pricier = more margin). Necessities (bread) shrug off high prices; luxuries (electronics, autos) don't.
- **Quality** — from factory Quality upgrades, input quality, and per-product **Research** (Market shares panel, Lv1–3 taking 30/60/90 days per level, paid upfront: +quality, cheaper production).
- **Brand** — Advertising upgrades build awareness (it decays without ads); owning **media** (Newspaper/Radio/TV) boosts all your brands and makes ads stronger, plus earns daily ad revenue.
- **Foot traffic** of the store's plot, and your **share vs. the 3 rival corporations** (Titan Goods price-cutter, Nova Products innovator, OldMoney brand monopolist), who react to your prices weekly.

## Upgrades (per building)

Four tracks, bought in the building's panel: **Capacity** (+35%/level throughput), **Quality (R&D)** (+9 quality/level), **Advertising** (brand building, daily cost), **Automation/COO** (+efficiency, auto price nudges). **⬆️ Upgrade All** buys round-robin across all tracks as far as your cash allows.

## Selling buildings

Select the building → scroll to the bottom of its panel → red **Sell** button (80% of value) → confirm. The plot is freed immediately.

## Money: loans & stocks

- **🏦 Loan $2.5M** (top bar): adds $2.5M debt at 9%/year, interest charged daily. **Repay** pays it down. Loans are for expanding winners, not rescuing losers.
- **📈 Stocks & takeovers** (sidebar): trade shares in yourself (buybacks raise your ownership %, issuing shares raises cash but dilutes you) and in the 3 rivals (monthly dividends on holdings). Own **50%+ of a rival** to unlock **🚨 Take over** — buy out the rest at a premium, liquidate their assets, and permanently eliminate a competitor.
- **🏢 Property:** Apartment/Office/Condo buildings collect daily rent scaled by traffic and city wealth, and appreciate over time.
- Monthly economics: wages/upkeep tick daily; watch **Profit/day** in the top bar and the milestone/net-worth quests.

## Cities

Unlock more cities from the tabs above the map:

| City | Unlock | Traits |
|---|---|---|
| Capital City | — | Balanced; full-strength rivals |
| Portside ⚓ | $1.5M | Imports 15% cheaper, rivals weaker, 6% shipping on supplies |
| Hillcrest 🌄 | $3M | +25% shopper demand (loves Autos/Electronics), imports pricier, 12% shipping |

Factories/stores in non-HQ cities pay shipping on inter-city supplies; brands and demand are per-city. **Quick-start builds in whichever city you're viewing.**

## Events & decisions

The news ticker drives strategy: demand trends, booms/recessions, wholesale supply shocks, rival price wars, seasonal peaks (toys/cake before holidays, apparel in spring/autumn) and regulation shocks.

**Decision events** open a popup with real trade-offs (auto-decides after 14 days if ignored):
- **🛡️ Insurance renewal** — buy a 360-day fire/flood policy (~1.5% of building value). Insured disasters cost nothing and cause no downtime.
- **🔥 Fire / 🌊 Flood** — pay ~22% of the building's value to repair immediately, or wait 10 days while that building is offline (halts production/sales).
- **✊ Strike** — accept +12% upkeep for 90 days, or refuse and run factories/farms at 50% for 6 days.
- **📦 Recall scandal** — pay to recall and protect the brand, or deny and lose awareness/loyalty.
- **⭐ Celebrity endorsement** — $600K for +25 brand awareness and +5 loyalty on a product.

Rivals now retaliate directly when you take ≥18% of their specialty product (price cuts, ad blitzes, or a competing store in your city), improve gradually, and the **Rivals** panel shows a ranked **Richest Companies** leaderboard.

## Global Markets page

Switch to **🌍 Global Markets** (tab under the top bar) for the overseas stock exchange:

- **35 foreign companies** across 10 sectors — Technology, Automotive, Materials, Energy, Finance, Healthcare, Logistics, Consumer, Telecom and Utilities — from Japan, USA, Germany, UK, Norway, Chile, Singapore and more.
- Prices move **every game day** with volatility, momentum, mean reversion, a world index, and occasional **sector shocks** (whole industries rally or sell off after global news).
- **Market News & Rumors feed** on the page: company headlines (earnings beats/misses, contract wins, probes, downgrades…) move that stock, and **rumors** push a stock modestly until they resolve 2–4 days later as ✅ **confirmed** (bigger move) or ❌ **denied** (price snaps back). The latest headline also shows on the company's card.
- **Buy % slider** on each card (and in the Details panel): slide to pick a percentage of the whole company and buy it in one order — no repeated clicking. Quick $250K/$1M/250K-sell/all-sell buttons and a custom share count in Details are also available.
- **Trading costs & orders:** 0.2% commission each way; place **limit/stop** buy/sell orders in the Details panel (they fill automatically when the price crosses your trigger) and cancel open orders there.
- **Shorting & margin:** open shorts (max 50% of float) to profit from falling prices, cover to realise P&L; borrow up to 50% of your stock portfolio value on margin at 8%/yr — if your loan exceeds 65% of collateral a **margin call** liquidates holdings.
- **Fundamentals & earnings:** every card shows P/E, EPS, yield and market cap; companies report **quarterly earnings** (EPS beat/miss moves fair value and the stock), occasionally **IPO** (new listings) or go **bankrupt/delisted** wiping shareholders out.
- **Acquire an overseas company:** buy 50%+ of its shares, then click **🚩 Acquire** to buy the remaining float at a premium (a rival bidder may contest your first bid and raise the price). Wholly-owned subsidiaries stop trading and pay their daily profit (~$5K–$21K/day) straight into cash.
- **Sell a subsidiary again:** on an acquired company's card (or its Details panel) use **Sell 25% / 50% / Sell all**. It spins back onto the exchange, the sold shares turn into cash (0.2% fee, big blocks move the price down slightly), you keep any unsold stake as normal tradable shares, and daily subsidiary income stops.
- Sort/filter the page by sector, search name or ticker, and sort by day change, market cap, P/E, yield or name.
- The game keeps running while the page is open; the top bar (cash, net worth, speed) stays visible. Switch back with **🏙️ City**.

## Saving

Autosaves periodically (at most ~once per real minute, to limit SSD writes) and on F5/tab close — so a casual reload never loses progress — plus 💾 Save on demand and ↺ Reset for a fresh company. Saves are per-browser-origin — serving on a different port/host starts a new save slot.

## Beginner tips

1. Hit **⚡ Quick-start** for an instant Bread chain, then experiment with prices.
2. Keep one store's price near the reference price while you learn; raise it once quality/brand grow.
3. Integrate early: farm → factory → store beats reselling wholesale within a few in-game months.
4. Reinvest in Advertising + Quality before raw Capacity — share follows quality/brand.
5. Mines/farms on quiet plots; stores downtown. Sell depleted mines promptly.
6. Use Upgrade All on your cornerstone buildings once cash flow is rolling.