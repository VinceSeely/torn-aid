# torn-aid

Torn City companion, built as a single MUI-styled userscript. The first feature is a flight inventory planner that reads foreign stock from YATA.

## Status

Flight planner works end to end against stubbed APIs: the built userscript has been rendered in headless Chromium with fake YATA and Torn responses. It hasn't yet been loaded in Tampermonkey on a real Torn page or called against the live APIs.

Market prices come from the Torn API (`torn?selections=items`, field `market_value`) using the player's own key. Carrying capacity is a setting the player enters (default 35).

## Using it

### Install

1. Install a userscript manager in your browser, such as Tampermonkey.
2. Get `torn-aid.user.js`, either way:
   - Download the `torn-aid-userscript` artifact from the latest successful run on the repo's GitHub Actions page and unzip it.
   - Or build it yourself with `npm ci && npm run build`. The file is `dist/torn-aid.user.js`.
3. Open the file in your userscript manager (in Tampermonkey: Dashboard, Utilities, import from file, or create a new script and paste it in) and install it.
4. The first time it makes a request, Tampermonkey asks to allow connections to `yata.yt` and `api.torn.com`. Allow both, or the panel can't load data.

### First run

1. Open any page on `https://www.torn.com/`. A dark "Flight inventory" panel appears in the bottom-right corner.
2. The Settings section opens by itself when no key is saved. Enter:
   - **Torn API key**: your own key. Public access is enough. Create one in Torn under Settings, API Keys.
   - **Items you can carry**: how many items you can bring back on one trip. The default is 35, which is a placeholder, so set your real number.
3. Click Save. The panel loads straight away.

### Reading the panel

- Pick a country tab. The chip shows how old YATA's stock data for that country is.
- Each row is an item you could buy abroad. Columns:
  - **Units**: the smaller of the quantity in stock and your capacity.
  - **Cost**: the price abroad, per item.
  - **Market**: Torn's market value, per item.
  - **Est. profit**: units × (market − cost). Rows are sorted by this, highest first.
- Items with no market value are left out.
- **Refresh** reloads the data. Stock is cached for 5 minutes and prices for 30 minutes, and YATA itself updates about hourly, so refreshing sooner changes little.
- **Settings** reopens the key and capacity fields.

### War targets

1. Click **War** in the buttons under the panel (click the active button again to hide the panel). It remembers your choice.
2. Enter the enemy faction's ID and click **Load**. It uses the same API key as the Flights panel, so set that first.
3. The list shows each member sorted by how soon you can hit them: Okay first, then hospital or jail by soonest release (with a live countdown), then travelling, then abroad. **Attack** opens Torn's attack page for members who are Okay.
4. It refreshes every 30 seconds. The countdowns tick every second without a new request.

### What the messages mean

- *YATA is unavailable. Showing cached data.* YATA couldn't be reached, so you're seeing the last saved copy. Check the chip for its age.
- *Add your Torn API key to load market prices.* No key is saved, so there are no profit numbers yet.
- *Using cached prices: ...* The Torn API call failed (for example a wrong key or a rate limit) and the last saved prices are shown.
- *None of the items here have a market value.* Torn has no market value for anything in that country's stock.

### Notes

- The profit figure is an estimate. It uses Torn's average market value, not the cheapest current listing, and ignores travel costs and any selling fees.
- Your API key stays in the userscript manager's storage in your browser and is sent only to `api.torn.com`.

## Layout

- `src/core/gm.js`: shared GM helpers. Prefixed storage, `getJson` over `GM_xmlhttpRequest`, and a TTL cache with stale fallback. New features should build on these, not copy them.
- `src/api/torn.js`: Torn API client. Loads item market values with the player's own key and caches them for 30 minutes.
- `src/api/yata.js`: reads YATA's foreign-stock export, with a client-side cache and stale fallback.
- `src/planner/rank.js`: pure ranking logic (profit = units × (market − abroad cost)), tested in `test/`.
- `src/war/targets.js`: pure logic that turns a faction's member list into ranked targets, tested in `test/`.
- `src/ui/WarPanel.jsx` and `src/ui/App.jsx`: the war targets panel and the Flights/War switcher.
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

The war helpers take their feature set from Hypercube (Tesseract [53940], itself built on War Tab 2.1 by TribeLoop) and the Wartorn Companion. Hypercube is MIT-licensed per its author's statement to this project, and Wartorn Companion declares `@license MIT`. The war targets code so far is written from scratch. If code is copied from either one later, keep its copyright notice with it. The key-sharing "pool" in Hypercube is deliberately not carried over: keys are the player's own and go only to `api.torn.com`.

YATA's source is GPL-3. This project calls YATA's public API and doesn't copy its code.

## Development

```
npm ci
npm run ci   # tests, build, userscript header check
```

The built script is `dist/torn-aid.user.js`. CI uploads it as the `torn-aid-userscript` artifact.
