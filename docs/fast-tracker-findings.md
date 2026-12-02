# Fast Tracker (dobre.ftp.sh): what we found

Status: **parked.** We are not using this service. This note records what was learned so it need not be looked up again.

Everything below came from public pages, scripts and the server's own published API description. No endpoint of the service was ever called, and no Torn API key was used with it.

## What it is

- A Torn City toolkit at `dobre.ftp.sh`, titled "Fast Tracker". Its home page links four tools: **War** ("ranked war rosters, target intel, and dibs"), **Monitor**, **Reviver** and **Pumpkin**.
- The server is a FastAPI application. Its policy endpoint (`GET /fast-tracker/policy`) names an official client, a userscript `fast-tracker.user.js` on `honkhub.org`, with a minimum version (1.89 when read). The robots file points to a sitemap on `war.what-the-f.de`, so the same people probably run those sites too.
- The domain `ftp.sh` is a free dynamic-DNS domain, so the service may run on a personal machine. Its stylesheet comes from `fast-tracker-css.pages.dev`.

## Who runs it, licence, terms

- Not stated anywhere we could read. The generated API description has the default title "FastAPI" and no contact, licence or terms of service.
- No public git repository was found. GitHub repository searches for `dobre`, `Fast Tracker`, `honkhub`, `what-the-f`, `fast-tracker-css` and `fast-tracker.user.js` returned nothing relevant, and web searches found nothing under those names. (GitHub code search needs a login, so it could not be tried.)
- The one place that might name a homepage, repository or licence is the header of `https://honkhub.org/fast-tracker.user.js`. That host was not reachable from the session that did this research. This has **not** been read.

## The API it publishes

The server publishes its own description at `/openapi.json` (about 120 KB, about 100 paths) and a `/docs` page. The routes relevant to war work:

| Route | What it does |
| --- | --- |
| `POST /war/{enemy_faction_id}/dibs` | Toggle a dib on a target. Body: `tracked_user_id`, optional assist-lottery fields. |
| `GET /war/{enemy_faction_id}/dibs/updates?since_seq=&wait=` | Long-poll for dib changes (waits up to 55 s). The response shape is not given in the description. |
| `POST /war/{enemy_faction_id}/assists` | Toggle an assist. |
| `GET /users/{user_id}/war` | The user's war state: war id, both factions, start, end, target, winner, chain figures. |
| `GET /sse/{client_id}` | A server-sent-events war stream. |
| `/groups/...` | Groups, members, per-group dibs and dib settings, war-target notes, target notes. |
| `GET /auth/status`, `GET /users/{id}/alliance` | Session check and alliance check. |

Its web app also receives live roster and dib state over a WebSocket, `wss://dobre.ftp.sh/ws/{userId}`, using a private message protocol that the page version-checks (it reacts to `WAR_VERSION_MISMATCH` and `WAR_RESYNC`).

## Authentication

- The player's **Torn API key** is sent in an `x-api-key` header on every request, and is kept in the browser's local storage. It is also sent inside a WebSocket message.
- The site's background script also puts the key into URLs for third parties (tornstats.com and ffscouter.com).

## Why we are not building on it

1. Every faction member's Torn key would go to a third party on every call. The design we chose for our own server sees a key once and forgets it.
2. It is someone else's service with no stated permission for outside scripts, no documented contract, and a minimum-client-version check that suggests it expects its own client.
3. Live state also flows over a private WebSocket protocol that changes with their releases.

## A security observation, for the owner if they are ever contacted

The public API description lists administration routes, including API-key management, relays of Torn requests, user impersonation and alliance administration. They are presumably protected, and none was called, but publishing the list is unwise. This was not reported to anyone.

## If this is revisited

- Read the `honkhub.org` userscript header for an author, homepage, repository or licence (needs that host to be allowed).
- Ask the owner for permission, and for a stable documented read endpoint for dibs plus token-based sign-in, so a third-party script would never handle their private protocol.
- Otherwise continue with our own faction war room (`worker/`), which is built and tested but not yet deployed or used by the script.
