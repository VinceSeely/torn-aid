# torn-aid

Torn City companion, built as a single MUI-styled userscript. The first feature is a flight inventory planner that reads foreign stock from YATA.

## Status

Early scaffold. The YATA client, the ranking logic and the panel are written. Nothing has been built or run yet, and market prices and carrying capacity are not wired to a real source.

## Layout

- `src/api/yata.js`: reads YATA's foreign-stock export, with a client-side cache and stale fallback.
- `src/planner/rank.js`: pure ranking logic (profit = units × (market − abroad cost)), tested in `test/`.
- `src/ui/FlightPanel.jsx`: MUI panel with country tabs and the ranked table.
- `src/main.jsx`: mounts the panel. It skips `CssBaseline` so Torn's page isn't restyled.
- `vite.config.js`: builds `torn-aid.user.js` through `vite-plugin-monkey`.

## YATA endpoints

Verified from YATA's public source (`api/urls.py` and `api/views/travel.py`, upstream repo `Kivou-2000607/yata`):

- `GET https://yata.yt/api/v1/travel/export/` returns `{ stocks: { <country_key>: { update, stocks: [{ id, name, quantity, cost }] } }, timestamp }`. The server caches it for one hour.
- `POST https://yata.yt/api/v1/travel/import/` accepts contributed snapshots. Imports are only stored for clients YATA has verified. Unverified clients get a message instead, and their data isn't saved.

Not yet tested against the live server.

## Open items

- Source for market prices (needed to estimate profit).
- Carrying capacity, which depends on the player's travel setup.
- Whether to contribute snapshots back to YATA. It's opt-in, and it only takes effect once the client is verified.
- Confirm YATA's terms for third-party use before publishing.

## Licensing

YATA's source is GPL-3. This project calls YATA's public API and doesn't copy its code.

## Development

```
npm install
npm test
npm run build
```
