# CAPCITY — Improvement Ideas

Backlog of gameplay, AI and feedback ideas to make the game more fun and challenging.
Ordered by fun-per-effort. Status notes are tracked inline.

---

## 1. Challenge: make rivals actually fight back — ✅ IMPLEMENTED

- **Direct reactions to the player** — ✅ when your share of a rival's specialty product reaches 18% and you run a store for it, they retaliate every ~2 weeks: price cut (·0.88), ad blitz (+9 brand, +1.5 quality), or opening a competing store in your city. News flashes announce each move.
- **Rival expansion into your territory** — ✅ rivals grow their facility count weekly-income permitting and every store opening (in their specialty or contesting your bestseller) appears in the news; per-city cap 30.
- **Rival growth** — ✅ quality drifts up slowly every week for all rivals on top of personality adaptation (innovators faster).
- **Ranked net-worth leaderboard** — ✅ Rivals panel now shows a Richest Companies table: your net worth vs each active rival (cash + 85% facility value), sorted, with your rank.

## 2. An event deck that forces decisions — ✅ IMPLEMENTED

Decision events open a modal popup with choices (auto-decides after 14 days if ignored):

- **🛡️ Insurance renewal** — offer appears early (~day 45) and renews after expiry + 120-day cooldown: pay ~1.5% of facility value for 360-day fire/flood cover (min $100k).
- **🔥/🌊 Fire or flood** — random disaster at one of your facilities (~0.5%/day when you own 2+ buildings): if insured, fully covered (no cost, no downtime); if uninsured, choose to pay repairs (~22% of facility value) or wait 10 days with that building offline (halts production/restocking/sales; warned in panel & label).
- **✊ Workers' strike** — with 3+ production buildings: accept +12% upkeep for 90 days, or refuse → factories/farms at 50% output for 6 days.
- **📦 Quality scandal / recall** — pick a real product you sell with awareness > 35: pay ~$400k+ to recall (loyalty +3) or deny (awareness −35%, loyalty −40%).
- **⭐ Celebrity endorsement offer** — pay $600k for +25 brand awareness and +5 loyalty on a chosen product.
- **🏛️ Regulation event** — one product takes a −20% demand hit for ~60 days (cakes, toys, furniture, apparel, electronics).
- Economy bar shows active insurance days, wage deal days, strike days; selected-building panel shows offline countdown.

## 3. Real strategic choices (depth) — TODO

- **Workers & executives** — hire COO/CMO/CTO with salaries and skills; staff experience affects quality/productivity.
- **Product quality tiers & research branches** — branches pick what they improve (quality vs. cost vs. shelf appeal) instead of linear Lv1–3.
- **Store specialization** — specialist single-product stores get a bonus vs. general stores, or big-box superstores.
- **Contracts** — fixed price/volume deal for 30 days locking capacity/prices.
- **Dated seasonality events** — plan inventory for holiday toy/cake rush.

## 4. Fun & feedback (cheap, high impact) — TODO

- **CEO dashboard charts** — profit & sales history sparkline, net worth graph vs. rivals, market-share history. **Do this later.**
- **Quarterly report card popup** — best/worst building, biggest cost, market share gained. **Do this later.**
- **Achievements / rival-specific goals** — e.g. "Beat Titan in Apparel", city-development goals.
- **Visible world reactions** — "SALE" banners, changing shop awnings, construction cranes, headline ticker.

## 5. Replayability: scenarios / campaigns — TODO

- **Scenario goals with constraints** — "Reach $25M in 5 years", "Dominate Autos with no loans", "Survive the recession", "Take over Titan Goods Co."
- **Difficulty presets** — starting cash, rival aggressiveness, land prices, event frequency.
- **Run scoring** — best day / cash / time leaderboard in localStorage.

---

## Suggested build order

1. ~~Rival reactions + visible land/takeover aggression~~ ✅
2. ~~Event deck with trade-offs + insurance~~ ✅
3. **CEO charts / quarterly report** — **do this later**
