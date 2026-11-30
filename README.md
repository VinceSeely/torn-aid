# torn-aid

Torn City companion, built as a single MUI-styled userscript. The first feature is a flight inventory planner that reads foreign stock from YATA.

## Status

Flight planner works end to end against stubbed APIs: the built userscript has been rendered in headless Chromium with fake YATA and Torn responses. It hasn't yet been loaded in Tampermonkey on a real Torn page or called against the live APIs.

Market prices come from the Torn API (`torn?selections=items`, field `market_value`) using the player's own key. Carrying capacity is a setting the player enters (default 35).

## Layout

- `src/core/gm.js`: shared GM helpers. Prefixed storage, `getJson` over `GM_xmlhttpRequest`, and a TTL cache with stale fallback. New features should build on these, not copy them.
- `src/api/torn.js`: Torn API client. Loads item market values with the player's own key and caches them for 30 minutes.
- `src/api/yata.js`: reads YATA's foreign-stock export, with a client-side cache and stale fallback.
- `src/planner/rank.js`: pure ranking logic (profit = units × (market − abroad cost)), tested in `test/`.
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
