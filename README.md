# torn-aid

Torn City companion, built as a single MUI-styled userscript. The first feature is a flight inventory planner that reads foreign stock from YATA.

## Status

The flight planner, war targets, FF estimates, hospital alerts, war bar, chain targets, chain timer and chain alerts work end to end against stubbed APIs: the built userscript has been rendered in headless Chromium with fake YATA and Torn responses. It hasn't yet been loaded in Tampermonkey on a real Torn page or called against the live APIs.

Market prices come from the Torn API (`torn?selections=items`, field `market_value`) using the player's own key. Carrying capacity comes from the travel page when it shows it, otherwise from what the player enters.

## Using it

### Install

1. Install a userscript manager in your browser, such as Tampermonkey.
2. Get `torn-aid.user.js`, either way:
   - Download the `torn-aid-userscript` artifact from the latest successful run on the repo's GitHub Actions page and unzip it.
   - Or build it yourself with `npm ci && npm run build`. The file is `dist/torn-aid.user.js`.
   - Or open the gist install link from "Publishing to a gist" below, once CI has published to it. Tampermonkey installs it and then updates it by itself.
3. Open the file in your userscript manager (in Tampermonkey: Dashboard, Utilities, import from file, or create a new script and paste it in) and install it.
4. The first time it makes a request, Tampermonkey asks to allow connections to `yata.yt`, `api.torn.com` and `ffscouter.com`. Allow both, or the panel can't load data.

### First run

1. Open any page on `https://www.torn.com/`. A dark panel appears in the bottom-left corner, with buttons underneath: **Flights** (a plane), **War** (a fist), **Chain** (a chain), **Addiction** (a pill) and **Settings** (sliders). Click the active button again to hide the panel. On a phone or in Torn PDA the buttons are icons only, so they fit; on a wider screen each has its label too. **Settings, Tab buttons** forces icons only or icons with labels.
   - **Sizing:** the widget fits the window it is open in. Panels are at most 480 px wide and never wider than the window, they scroll inside themselves instead of running off the top, and on narrow windows (phones) the tables use fixed columns so every column, including Attack, stays visible. Long names wrap, travel statuses are shortened (for example "→ Mexico", with the full text on hover), and below 400 px wide the level column is hidden. It sits 56 px above the bottom edge to clear Torn's own bottom bar.
   - **Moving it:** drag the **⠿** grip next to the buttons to put the widget anywhere on the screen, with a mouse or a finger. When it is collapsed you can drag the small tab itself, and a short tap still opens it. The spot is remembered, and the widget is kept inside the window, moving over if a panel needs the room. **Settings, Reset widget position** puts it back.
   - The **▾** button at the left of the buttons collapses the whole widget to a small **Torn Aid** tab. Click the tab to open it again. While collapsed it still polls and raises alerts, and the tab shows the chain count and timer while a chain is running. Your choice is remembered.
2. The first time, Flights, War and Chain each show a **Torn API key** box. Paste your key and click Save. A notice at the top-left tells you at once whether the key works and which faction it found. A key that fails the faction check is still saved, because Flights needs only a Public key.
3. For everything else, open **Settings** and enter:
   - **Torn API key**: your own key. Public access is enough. Create one in Torn under Settings, API Keys.
   - **FFScouter key** (optional): from ffscouter.com. Without it there are no fair fight estimates and no target search.
   - **Items you can carry**: how many items you can bring back on one trip. The app works this out from your perks, so you usually do not need to; see below.
   - **Faction to target outside a war** (optional): a faction ID. During a ranked war the war enemy is used instead.
   - **Your faction ID** (optional): only needed if Torn will not tell us your faction from your key.
4. Click Save. The War panel opens and loads. Changing the key clears the cached faction lookup, so the new key's faction is used straight away.

### Refill estimates and the item view

- **History:** YATA only publishes the stock as it is now (refreshed about hourly), so it has no history to fetch. Torn Aid records every YATA update in your browser (7 days kept) and works out refills from that. A restock is a rise in quantity between two updates; the gaps between restocks give the cycle. Alone it starts empty, so each item says **Learning** until it has seen enough, and it only collects while the script is running. The shared history below fixes that. Estimates are only as precise as YATA's updates, about an hour.
- **Status line:** under each item in the Stock table, for example "restocked 1h 00m ago · next ~2h 00m · empties ~1h 20m", or "restock overdue by 10m", or "out for 2h 00m".
- **Item view:** click any item in the Stock table, or in a route plan, to open it. It shows every country that sells it, ranked by net profit per hour of flying, with the flight time, cost, stock now and the stock expected when you land (from the pace it has been selling at). The best country gets a plain recommendation: leave now, or **leave in N minutes** to land just after the expected restock, or a warning when a restock looks overdue or no cycle has been seen yet.
- **Bring medical supplies?** The advice goes by how long you would wait abroad. Time in the air is safe, so landing with stock and leaving at once means no; a wait longer than your limit (default 15 minutes, change it in Settings) means yes; and when the restock time is unknown it says maybe. The item list is quoted from Torn's own description of your Ipecac and first aid kit items, so you can see what they do. This is a simple rule of mine; tell me if yours is different.

### Departure times and stock on landing

The stock history is used to predict how much will be on the shelf at any future moment, so a flight can be timed for when stock will be there.

- **The model:** from an item's history it takes the **selling pace** (how fast the stock falls) and the **restock rhythm** (how often it refills, and to what level). The predicted stock at a time is today's stock, running down at that pace, jumping back up to the usual refill level at each predicted restock. With no pace known it assumes nothing sells; with no restock cycle seen it assumes no refill. A thin history therefore gives a cautious answer, never an invented one.
- **Item view, "When to leave":** click a country in the item view (the best is chosen to start with) to see the same flight leaving now, then every 30 minutes for six hours: when you would **leave**, when you would **land**, the **stock on landing**, how many you could actually buy, and the net profit. The best departure is marked. A **~** after the stock means a restock is predicted close to that landing, so it could fall either side (YATA updates only hourly, so nothing is more precise than that).
- **Route plan:** every trip now shows **Leave 10:13 PM (now) · land 10:39 PM**, and how much of each item is expected on the shelf when you land, for example "Jaguar Plushie ×17 (~77 expected)". The plan also gets a **back by** time. With **Predict stock at landing** ticked (the default), each trip is planned against the stock predicted for when it lands, not today's shelf, and a trip can **wait at home** until a restock is due ("after waiting 1h 15m"). Stock bought on one trip comes off the prediction for the next. Untick it to plan against today's shelf as before. The forecast makes plans more cautious: in a test, the same five hours planned about $293,600 with it and $367,000 without, because the shelf does not stay full.
- **Limits:** the prediction is only as good as the history behind it (see the stock history section), so it is rough until a few restock cycles have been recorded, and it assumes the past rhythm continues. Times are shown in your computer's local time.

### Shared stock history (no server)

A GitHub Actions workflow, `.github/workflows/collect-stock.yml`, runs once an hour and adds YATA's current export to `stock-history.json` in the same gist the script is published to (14 days kept). The script reads that file (at most every 30 minutes) and merges it into its own history, so refill estimates work from the first day, and everyone using the script sees the same data. It needs only the `GIST_TOKEN` secret that publishing already uses, and does nothing without it.

- **Why hourly:** YATA rebuilds its export at most once an hour (its code caches it for 3600 seconds), so polling every minute or every 5 minutes would see the same data a few minutes earlier. GitHub's free cron cannot go under 5 minutes anyway, and it is best-effort, so runs are often late. On a private repo the free plan gives about 2,000 Actions minutes a month and each run bills at least one, so hourly (about 720) fits, while every 5 minutes (about 8,600) would not. Move the collector to a public repo if you ever want a faster schedule.
- **YATA:** the collector makes one request an hour, with a plain `User-Agent` of `torn-aid-stock-collector (hourly)`. YATA's `robots.txt` disallows automated access and its terms for third-party use are still unconfirmed, so asking its owner is worth doing. To stop collecting, disable the workflow in the repo's Actions tab.
- **Failures:** if YATA is down or answers oddly, the run reports a warning and the file is left as it was. Both workflows retry the push if they write to the gist at the same moment.
- **Run it now:** Actions, Collect stock, Run workflow. Locally, `node scripts/collect-stock.mjs some-file.json` adds one update to a file.
- **Not in a gist build:** a build made on your own machine has no shared history and keeps only its own.

### Your plane, capacity and ticket costs

- **Plane (Auto):** the Plane box defaults to **Auto**, which uses the fastest plane that needs nothing bought. Private jet is assumed when your shares in the private jet stock (Wind Lines Travel) reach what Torn says the benefit needs. Airstrip is assumed when your perks list "+ Access to airstrip" or you own a private island with that upgrade. Business class can always be bought, so it is never assumed: pick it yourself. These checks use your API key, which needs access to your stocks and properties (a Public key cannot read them). When something cannot be read, the panel says what and you pick the plane by hand. Results are cached for 6 hours.
- **Capacity:** worked out in this order, and the Plan tab says which one it used: **Set by you** (a number you typed always wins), **From the travel page** (Torn prints "You are carrying 1 / 11 items" only while you are abroad), **From your perks** (see below), **Travel page, last seen**, and finally **Assumed base**. The page's number is kept separately and never written over yours.
- **Carry from your perks:** your key's perks list has a line for each thing that adds carry, for example "+ 2 travel items (Medium Suitcase)". The carry is Torn's base of **15** plus every "+ N travel items" line, so a Medium Suitcase gives 15 + 2 = 17, and a faction perk such as "+ 9 travel items" will be added by itself as soon as Torn lists it. The 15 is worked out from a real account (17 with a +2 suitcase); if yours differs, type your number once and it is kept. This needs a key that can read perks (Limited access).
- **Extra later:** put the extra items you expect to get, for example +9 when you become a full faction member, in **Extra later** and tick **Plan with it** to plan for the bigger total (shown as, say, "26 items"). Untick it to go back to what you carry now. It is kept separate so a plan never assumes items you do not have yet. If one of your current perks already adds that exact number, a warning says Extra later would count it twice, with a **Clear it** button.
- **Already in flight:** the Plan tab asks Torn where you are (needs your key) and starts from there. Flying out: that trip comes first, its ticket counts as paid, and you shop when it lands. Already abroad: shop now, then fly home. Flying home: the plan starts when you land. The time you set aside counts from now, so a flight already under way uses part of it, and the plan says if it runs past.
- **Other items when a category runs short:** with a category filter on, the plan fills any carry the chosen categories cannot, using the best of the other items. Only items that make a profit are used, never a loss, and they are marked "other category". Untick **Suggest other items if my categories run short** to keep to your categories.
- **Selling fees:** two boxes, **5% market** (on by default) and **10% anonymous** (off by default), take their share off what every item except flowers and plushies sells for, before working out profit. They add up, so with both ticked the cut is 15%. Whether Torn adds them or applies them one after the other is an assumption. The Stock list's own profit figures do not include the fee.
- **Carry does not match your perks:** your perks are looked up again every half hour, and **Check my travel data** looks them up now and updates the plan too. If a number you typed, or the travel page's, is being used instead of what your perks add up to, a note says so with a **Use N** button.
- **Reading the travel check:** a property whose upgrades are all switched off reads "none installed (N possible)"; "none named" means Torn sent upgrades in a form the script could not read.
- **Your values are never overwritten:** a carry you typed beats the travel page, and the page's number is kept separately (as the last one seen) and used only when you have not set one, so visiting the travel page no longer replaces your own figure. If the page disagrees with your carry, the Plan tab says so and offers **Use N**. Cash you type in the Plan tab is saved too, so closing and reopening Flights no longer swaps it back to the page's figure. A reset (below) is the only thing that forgets a value of yours.
- **Resetting what you changed:** whenever you type over a value the app works out by itself, a **You changed:** row appears in the Plan tab with one button per change, each saying where it goes back to: **Cash →** the page's figure, **Carry →** whatever the app works out (the travel page, your perks, or the base 15), **Extra later →** none, **Plane →** Auto, **Hours →** 2. Press one to put just that back, or **Reset all**. The row is empty when nothing differs. In **Settings**, a ↺ appears inside any field that differs from its default (carry, the two faction IDs, the chain alert seconds and hits, the wait limit); press it, then Save. On the War and Chain tabs, **↺ Clear** removes your fair fight limits. Saving Settings no longer marks your carry as "set by you" unless you actually changed it.
- **Check my travel data:** a button in the Plan tab that asks Torn for exactly what the detection reads (your properties and their upgrades, the perk lines that mention travel or carrying with the carry sum and the airstrip check, and your private jet stock holding) and prints it as plain lines, never showing your key. Use it when Auto picks the wrong plane. An airstrip is recognised under the names Airstrip, Landing strip, Runway and Airfield, on a Private Island.
- **Ticket costs:** plans and the item view subtract the ticket to get there (Mexico $6,500 up to South Africa $40,000 on a standard airliner), so a trip has to pay for its own flight. The way home is taken to be free. Untick **Count ticket costs** to leave them out. Prices and times are in `src/data/flights.js`, from Torn's usual figures. Business class is assumed to cost 4 times the standard ticket; check that, and the others, against the travel agency page.

### Addiction tab

The **Addiction** button shows your drug addiction penalty and what to do about it. It is built on the approach of the Torn Addiction Watch userscript (the same data and the same kind of estimates), written from scratch for this widget. It needs your Torn key, and refreshes every minute while the tab is open.

- **Your penalty:** the big figure is the battle-stat penalty read from your status icons, with a colour band (fine under 5%, watch it from 5%, high from 10%, critical from 15%), the addiction points it works out to, and a chart of the readings this browser has kept (up to 120): percent up the side, times along the bottom, your target as a dashed line, a dotted forecast of where waiting alone takes you (one natural decay a day at 03:30 TCT, up to a week), a diamond wherever a rehab brought it down, a legend, and a line of low, high and change. Tap or hover a dot for its value and time. With no addiction icon showing, it says so instead of guessing.
- **Advice:** whether natural decay alone gets you to your target, or whether rehab is the faster way.
- **Rehab:** rehabs done (from your personal stats), what the next one should take off, how many rehabs it takes to reach your **Target** and what that costs at your **Cost per rehab**. Both fields have a ↺ when changed from their defaults (4% and $250,000). **Use in the flight plan** ticks the Plan tab's rehab box and fills in the total cost.
- **Work penalty target:** set the working-stat penalty you want to get down to (in points, as your company page shows addiction) and the rehab plan aims for it. Torn does not publish how the two penalties relate, so the tab assumes they scale together and calibrates from your own two readings now (your work penalty against your addiction %). The plan uses whichever of the two targets is lower; leave it at 0 to use only the % target. It needs your key to be able to read your company (Limited access).
- **Check what Torn sends:** a button at the bottom of the tab that asks Torn (icons, drug stats, profile, bars and your own company record) and lists every field that mentions addiction, with where it is, then says whether any looks like an addiction points total. Use it to see whether Torn gives the real points anywhere; no key is shown.
- **Learned drop:** the rehab figures start from a formula. When the count of rehabs you have done goes up between two of your readings and the penalty falls, the tab learns that drop (blended with earlier ones) and uses it from then on. Remove the chip to go back to the formula.
- **Natural decay:** a countdown to the daily decay (03:30 TCT), what one decay takes off at your level, and how many decays, and how long, it would take to reach your target by waiting.
- **Work performance:** your record in your company, from Torn: your position, days in the company, your effectiveness, and each part that makes it up (working stats, settled in, addiction, merits and so on, listed as Torn sends them, with the addiction part highlighted). It needs a key that can read your company, and says so if yours cannot or if you are not in one.
- **Company addiction forecast:** the addiction part of your work effectiveness only changes at the daily company update, at 18:00 TCT (the card counts down to it). Between updates the tab forecasts the next figure: today's official figure, plus points for any drugs you take, minus what rehabs remove, minus the daily decay (all of these are addiction points, 20 a day for the decay, not work points), then turned into company points at about 35 addiction points each. Drugs are noticed from changes in your drug counts between readings, so only ones taken while this has been watching are counted. The forecast is marked **≈** when it began part-way through a company day, or when doses could not be placed either side of an update. It shows nothing until it has seen an official figure after an update. The points per drug and per company point are rough community figures.
- **Cooldowns and drug counts:** live drug, booster and medical cooldown timers (they need a key with Limited access, and the tab says so if yours cannot), and your Xanax, overdose and total drug counts.
- **In the route planner:** after the Addiction tab has a reading above your target, the Plan tab's rehab box offers "Addiction tab: 7.5% just now, about 3 rehabs to reach 4%, $750,000" with a button to use that cost.
- **These are estimates.** The penalty is read from Torn, but the rehab and decay figures use community numbers that Torn does not publish: a log curve (12 x ln of points over 143), 20 addiction points of natural decay a day, and a cost per point (2,857 plus 12.85 for each rehab already done). They may be off, which is what the learned drop is for. Not built from the original script: the education warning, the Hot Turkey and Milk Sober book advisors, and the hospital med kit calculator.

### Planning a route from your cash and time

Open **Flights**, then **Plan a route**. Enter the cash you want to spend and the hours you have, pick your plane, and check how many items you carry. The plan lists the trips in order: where to fly, how long the round trip takes, what to buy there, what it costs and the profit.

- **Cash** is filled from Torn's sidebar money figure when the page has it. **Carry** can be filled from the travel page's "You are carrying 1 / 11" line with one click. Your hours, plane and carry are saved.
- **How it chooses:** each time it picks the country with the most profit per minute of flying that still fits in the time you have left, buys the best basket with the cash it has (limited by both your carrying capacity and your cash), and counts the profit as cash for the next trip. Repeat trips to one country are folded into one row such as "3 × Mexico".
- **Assume stock is full:** tick this in the Plan tab to plan as if every shelf were full enough to fill your whole carry. It shows the most the route could earn rather than what today's stock allows, which is useful when stock is low now but about to refill. It ignores the real quantities, so treat it as an upper bound.
- **Need rehab (Switzerland):** tick this when you need to go to rehab, which is in Switzerland. The plan then **starts with the Switzerland trip**, leaving straight away, even though it earns the least. It is tagged **Rehab**, keeps whatever profit its shopping makes, and the rest of your time is planned as usual afterwards. Enter the **Rehab cost** if you know it: it counts as spend on that trip, comes out of the profit and the cash, and the way home is still taken to be free. If there is **not enough time** (the Switzerland round trip is about 5h 50m on a standard airliner, less with a faster plane) or **not enough cash** for the ticket and the cost, the plan says so in a warning and carries on without the rehab trip. The cost and what rehab does are not read from Torn, so type the cost in yourself.
- **Stock:** with **Predict stock at landing** on, the plan follows the forecast above. Otherwise, unless you tick "Assume stock refills between trips", stock bought on one trip is gone for the next trip to the same country, because YATA only reports stock as it is now. That makes plans spread across countries.
- **Plane times (see also Auto above):** standard one-way times are Mexico 26, Cayman 35, Canada 41, Hawaii 134, UK 159, Argentina 167, Switzerland 175, Japan 225, China 242, UAE 271 and South Africa 297 minutes. Airstrip, private jet and business class cut them by 30%, 50% and 70%. These are Torn's usual figures, kept in `src/data/flights.js`. Check them against the travel page.
- **It is an estimate.** It sells at Torn's market value, ignores selling fees and delays, and the basket is built greedily when both cash and capacity limit it.

### Reading the panel

- Pick a country tab. The chip shows how old YATA's stock data for that country is.
- Each row is an item you could buy abroad. Columns:
  - **Stock**: what is on the shelf now. When your carry takes less than that, a grey **buy N** under it says how many (the smaller of the stock and your capacity), which is what the profit is worked out on.
  - **Cost**: the price abroad, per item.
  - **Market**: Torn's market value, per item.
  - **Est. profit**: the units you would buy × (market − cost). Rows are sorted by this, highest first.
- Items with no market value are left out.
- **Cash for a full carry:** in the item view, a grey **full:** figure under each country's Cost is the cash to bring to fill your whole carry with that item: your carry times its price there, plus the ticket. Hover it for the working.
- **Profit if the stock is full:** when an item has fewer in stock than you can carry, a grey **full:** figure appears under its Est. profit, showing what a full shelf would let you make (your whole carry times the margin). It shows only where stock is the limit. The item view has the same **full shelf** figure for each country.
- **Item type filter:** buttons above the list pick which kinds of item to show: Plushies, Flowers, Drugs, Armor, Weapons and Other (anything else). Pick any number, or **All** to clear. The choice is saved, and it also limits what the route planner considers. Types come from Torn's item list, the same request that gives market values, so the buttons need your Torn API key.
- **Excluding items (and getting them back):** click the 🚫 beside an item in the stock list, or **Ignore** in its item view, to leave it out everywhere: it disappears from the stock list and from route plans. A notice with **Undo** appears right after, for about ten seconds. The **Excluded items (N)** chip above the list opens every excluded item with an **Add back** button on its row (and **Add all back**). The same list is in **Settings** under *Items excluded from flights*, so you can add items back even when the stock is not showing. The list is saved, and each item is kept by name, so one that is out of stock at the moment can still be added back. It does not affect the War and Chain tabs.
- **Item pictures:** each item shows Torn's own picture beside its name, here and in the route plan. They load from `torn.com/images/items/<id>/large.png` as ordinary page images, so they need no extra permission and no API call. An item whose picture fails to load simply shows without one.
- **Refresh** reloads the data. Stock is cached for 5 minutes and prices for 30 minutes, and YATA itself updates about hourly, so refreshing sooner changes little.
- **Settings** reopens the key and capacity fields.

### War targets

- **Who is targeted:** while your faction is in a ranked war (or one is about to start), the list is the war enemy's members, found automatically from your key. Otherwise it uses the faction ID from Settings. During a war the war enemy always wins over the saved faction.
- **Order:** members you can hit now come first (Okay), then hospital or jail by soonest release with a live countdown, then travelling, then abroad. **Attack** opens Torn's attack page for members who are Okay. It refreshes every 30 seconds, and the countdowns tick every second without a new request.
- **FF filter:** set a **Min FF** and a **Max FF** above the list to hide targets outside the fair fight range you want to hit, for example Max 3 to skip anyone much stronger than you. Leave a box empty for no limit. Your range is saved, and it also applies to Chain targets. Players with no FF estimate are always shown, since there is nothing to judge them by.
- **FF column:** FFScouter's fair fight against you (green up to 2, amber up to 3.5, red above). Hover it for the estimated stats. Estimates are cached for an hour.
- **Out-of-hospital alerts:** click the bell on a member in hospital or jail, or **Alert all**. When they leave, a green notice appears at the top left with a short beep and vibration where the browser allows it. Alerts keep working while the panel is hidden, as long as the Torn tab is open. Each alert fires once. The bell list is saved across page loads.

### War bar

While a ranked war is on, a strip under the panel shows both scores, the lead (or "Behind by"), how close the leader is to the war target, both chain counts and how long the war has run. Before the start time it shows a countdown.

### Chain targets

- **Once a ranked war has started:** only the war enemy's members who are Okay, so the chain and the war push the same way. **Before the war starts**, Chain targets use the normal FFScouter search below and show a note with the countdown, then switch to the enemy when the war begins. (The War tab still shows the upcoming enemy, so you can scout them early.) With an FFScouter key they are ranked best first: players estimated no stronger than you by the most respect, then stronger ones weakest first. Without a key they are sorted by level.
- **Outside a war:** FFScouter's target search, within your Min FF and Max FF (1 to 3 if you leave them empty), up to 50 players, cached for 5 minutes. It needs the FFScouter key.

### Chain timer and alerts

- **Timer:** your faction's chain, from your key. It shows hits (with the chain's max), a live countdown, and the cooldown after a chain ends. It appears at the top of the Chain panel, and in a strip under the war bar while another panel is open. It disappears when no chain is running or cooling down.
- **Low-timer alert:** when a chain of at least 10 hits falls to 60 seconds left, a sticky orange notice appears with a beep and vibration. It fires once. A hit that pushes the timer back up re-arms it. Change the 60 seconds and the 10 hits in Settings. Set the seconds to 0 to turn chain alerts off.
- **Chain broke alert:** when a chain that was running ends with fewer hits, a sticky red notice says it broke and at how many hits. It waits for fresh data after the timer runs out, so a last-second hit is not reported as a break.
- **How fresh it is:** the timer comes from the Torn API, not from the Torn page, polled every 15 seconds, and every 4 to 5 seconds when the timer is near the alert threshold or has just run out. A hit made in the last few seconds can take that long to show. Alerts keep working while the panel is hidden, as long as the Torn tab is open.

### What the messages mean

- *YATA is unavailable. Showing cached data.* YATA couldn't be reached, so you're seeing the last saved copy. Check the chip for its age.
- *Add your Torn API key in Settings to load market prices.* No key is saved, so there are no profit numbers yet.
- *Using cached prices: ...* The Torn API call failed (for example a wrong key or a rate limit) and the last saved prices are shown.
- *Chain timer: ...* The chain request failed, for example the key cannot read your faction. Set your faction ID in Settings.
- *No ranked war found.* Your faction has no ranked war right now. Enter a faction to target in Settings.
- *FFScouter: ...* FFScouter refused the key or could not be reached. The list still works without estimates.
- *None of the items here have a market value.* Torn has no market value for anything in that country's stock.

### Notes

- The profit figure is an estimate. It uses Torn's average market value, not the cheapest current listing, and ignores travel costs and any selling fees.
- Your keys stay in the userscript manager's storage in your browser. The Torn key goes only to `api.torn.com`, in a request header. The FFScouter key goes only to `ffscouter.com`, in the URL, because that is the only way it accepts keys.

## If it does not show up (Torn PDA and phones)

- **Size:** the built script is minified, about 550 KB, because a script over 1 MB is a lot for a phone web view. For a readable build when debugging, build with `TORN_AID_NO_MINIFY=1`.
- **A tab that crashes no longer takes the widget with it.** If something fails while a tab draws, that tab shows "The ... tab hit a problem (Torn Aid 0.1.N)" with the error text and the start of the stack, right in the widget, so it can be photographed. The tab buttons keep working; **Try again**, **Go to Flights** and **Reset saved layout** are on the message. If the whole app fails, a plain message with the version is shown instead of nothing.
- **Saved values are checked when they are read.** Torn PDA's storage may give back JSON text, an empty string for a missing key, or numbers as text, where Tampermonkey gives back exactly what was stored. A saved value of the wrong type is converted or replaced by its default instead of reaching a panel and crashing it.
- **Text from Torn is made safe before it is drawn.** Torn sometimes sends a name or position as a small object (`{ id, name }`) where text is expected, and drawing an object as text makes React fail with "Minified React error #31". Names, positions, statuses and numbers read from the API now go through `src/core/text.js`, which turns an object into its name and ignores what it cannot use. This was what made the widget vanish in the Addiction tab, when a company position arrived as an object.
- **Which version is running:** Settings shows "Torn Aid version 0.1.N" at the bottom. Each push to `main` publishes a new version to the gist, so if PDA still shows an old number, reinstall from the gist link.
- If **nothing at all** appears, not even the small bar of buttons, the script is probably not being injected, which happens before any of this code runs. Check Torn PDA's userscript list for the script and any error it reports for it.

## Publishing to a gist

CI publishes every build on `main` to this gist, so you install from one link and Tampermonkey updates itself: https://gist.github.com/VinceSeely/8c0f3771097de8fdcddf22208ca6bcb9. The repo is private, so its own raw links would not work for Tampermonkey. The gist is secret: unlisted, but readable by anyone with the link.

**Install link:** https://gist.githubusercontent.com/VinceSeely/8c0f3771097de8fdcddf22208ca6bcb9/raw/torn-aid.user.js (Tampermonkey offers to install it when you open it).

One-time setup so CI may write to the gist:

1. Create a classic personal access token with only the `gist` scope: GitHub, Settings, Developer settings, Personal access tokens, Tokens (classic). Fine-grained tokens cannot write gists.
2. In this repo, Settings, Secrets and variables, Actions: add a **secret** named `GIST_TOKEN` with that token.
3. Push to `main`, or re-run the latest workflow. The "Publish to gist" step uploads `torn-aid.user.js` and `torn-aid.meta.js`.

How updates work: the built script carries `@downloadURL` and `@updateURL` pointing at the gist, and its version is `0.1.<run number>`, which rises on every CI run. Tampermonkey checks the small `.meta.js` file, sees a higher version, and installs the new script. Without the `GIST_TOKEN` secret the publish step is skipped. Builds on your own machine have no update links and version `0.1.0`, unless you set `TORN_AID_GIST_BASE` and `TORN_AID_VERSION`.

## Layout

- `src/core/gm.js`: shared GM helpers. Prefixed storage, `getJson` over `GM_xmlhttpRequest`, and a TTL cache with stale fallback. New features should build on these, not copy them.
- `src/api/torn.js`: Torn API client. Loads item market values with the player's own key and caches them for 30 minutes.
- `src/api/yata.js`: reads YATA's foreign-stock export, with a client-side cache and stale fallback.
- `src/planner/rank.js`: pure ranking logic (profit = units × (market − abroad cost)), tested in `test/`.
- `src/war/targets.js`: pure logic that turns a faction's member list into ranked targets, tested in `test/`.
- `scripts/collect-stock.mjs`: the hourly collector. `src/stock/forecast.js`: predicted stock at a future time and the departure-time table. `src/stock/history.js`, `trip.js`, `status.js`: recorded stock history and refill estimates, per-item trip advice, and the status wording. `src/api/travelSetup.js`: detects private jet and airstrip from your account. `src/planner/categories.js`: item categories and the filter. `src/planner/ignore.js`: the ignore list. `src/planner/overrides.js`: which Plan-tab values were typed over, and what each resets to. `src/planner/plan.js`, `src/data/flights.js`: the route planner and flight times. `src/core/page.js` reads cash and carry from Torn's page.
- `src/addiction/model.js`, `src/addiction/company.js`, `src/api/addiction.js`, `src/api/work.js`: the addiction maths (penalty and points, rehab plan, decay, learned drop), the company addiction forecast, and the Torn calls that feed them; `src/ui/AddictionPanel.jsx` is the tab.
- `src/war/war.js`, `ff.js`, `alerts.js`, `chain.js`: pure logic for the ranked war and war bar, fair fight ranking, hospital alerts and the chain timer and its alerts.
- `src/war/useWarData.js`, `useChain.js`: hooks that hold the war, enemy members, estimates, the chain and all alerts, so alerts work while panels are hidden.
- `src/api/ffscouter.js`: FFScouter estimates and target search.
- `src/core/settings.js`, `notify.js`: the player's settings and the alert beep.
- `src/main.jsx` raises MUI's menu, tooltip and notice layers above the widget (it floats at z-index 99999 over Torn) and stops menus locking the page scroll, so dropdowns appear on top.
- `src/ui/`: `layout.js` (shared sizes that fit any window), `useDraggable.js` (moving the widget), `PlanTab`, `FfFilter`, `ItemImage`, `CategoryFilter`, `IgnoredList`, `ItemDetail`, `App` (buttons, toast), `WarPanel`, `WarBar`, `ChainPanel`, `ChainTimer`, `SettingsPanel`.
- `src/ui/FlightPanel.jsx`: MUI panel with settings (API key, capacity), country tabs and the ranked table.
- `src/main.jsx`: mounts the panel. It skips `CssBaseline` so Torn's page isn't restyled.
- `vite.config.js`: builds `torn-aid.user.js` through `vite-plugin-monkey`.

## YATA endpoints

Verified from YATA's public source (`api/urls.py` and `api/views/travel.py`, upstream repo `Kivou-2000607/yata`):

- `GET https://yata.yt/api/v1/travel/export/` returns `{ stocks: { <country_key>: { update, stocks: [{ id, name, quantity, cost }] } }, timestamp }`. The server caches it for one hour.
- `POST https://yata.yt/api/v1/travel/import/` accepts contributed snapshots. Imports are only stored for clients YATA has verified. Unverified clients get a message instead, and their data isn't saved.

Not yet tested against the live server.

## Open items

- Read carrying capacity from the player's travel setup instead of asking for it.
- `market_value` is Torn's average price. It may differ from the lowest current listing.
- Whether to contribute snapshots back to YATA. It's opt-in, and it only takes effect once the client is verified.
- Confirm YATA's terms for third-party use before publishing.

## API keys

The Torn API key is stored only in the browser's userscript storage and is sent only to `api.torn.com`. A Public-access key is enough. Torn Aid never shares or pools keys.

## Licensing

YATA's source is GPL-3. This project calls YATA's public API and doesn't copy its code.

## Development

```
npm ci
npm run ci   # tests, build, userscript header check
```

The built script is `dist/torn-aid.user.js`. CI uploads it as the `torn-aid-userscript` artifact.

## War room server (in progress)

`worker/` holds a small Cloudflare Worker for faction war claiming, and `.github/workflows/deploy-worker.yml` tests it and deploys it once Cloudflare secrets exist. It is **not deployed yet and the script does not use it yet**.

- **What it does:** one shared room per faction. Members claim an enemy member, so nobody else can; claims expire after 5 minutes (15 at most), one person can hold 3, **claim first** hands two members different targets, and the room has shared war notes.
- **Sign-in:** a member's Torn key is sent once to `POST /auth`, checked against Torn's `/user/basic` and `/user/faction`, and forgotten. The Worker returns a signed token (7 days) with their player and faction, and uses it from then on. The key is never stored, never put in a URL, and never appears in an error. The faction comes from the token, so a member can only reach their own faction's room.
- **Tests:** `npm test` runs the Worker's 28 tests (rules, sign-in, and the whole API against a stand-in for Cloudflare's Durable Objects). It was also run in Cloudflare's real local runtime with `wrangler dev` and exercised over HTTP.
- **To deploy later:** add repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `WAR_SESSION_SECRET` (a long random string). Without them the workflow only runs the tests.
