// One Durable Object per faction holds that faction's war room. A Durable Object handles one request at a time against
// its own storage, which is what makes "only one person can claim a target" hold even when two press the button together.
import { claim, claimFirst, emptyRoom, release, setNotes, view } from './logic.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const STATUS = { claimed: 409, limit: 429, full: 507, 'not-yours': 403, 'none-free': 409, 'bad-target': 400 };

export class WarRoom {
  constructor(state) {
    this.state = state;
    this.calls = new Map(); // player -> [minute, count], to keep one member from flooding the room
  }

  tooBusy(userId, nowS) {
    const minute = Math.floor(nowS / 60);
    const [m, n] = this.calls.get(userId) ?? [minute, 0];
    const count = m === minute ? n + 1 : 1;
    this.calls.set(userId, [minute, count]);
    return count > 120;
  }

  /** Only the Worker calls this, after it has checked the token. Body: { user, nowS, ...action fields }. */
  async fetch(request) {
    const action = new URL(request.url).pathname.replace(/^\//, '');
    const { user, nowS, target, candidates, ttl, text } = await request.json();
    if (this.tooBusy(user.id, nowS)) return json({ error: 'slow-down' }, 429);

    const room = (await this.state.storage.get('room')) ?? emptyRoom();
    let result;
    if (action === 'state') return json(view(room, nowS));
    else if (action === 'claim') result = claim(room, user, Number(target), nowS, ttl);
    else if (action === 'release') result = release(room, user, Number(target), nowS);
    else if (action === 'claim-first') result = claimFirst(room, user, candidates, nowS, ttl);
    else if (action === 'notes') result = setNotes(room, user, text, nowS);
    else return json({ error: 'unknown' }, 404);

    if (result.room && result.room !== room) await this.state.storage.put('room', result.room);
    const after = view(result.room ?? room, nowS);
    if (!result.ok) return json({ error: result.error, claim: result.claim ?? null, room: after }, STATUS[result.error] ?? 400);
    return json({ ok: true, claim: result.claim ?? null, target: result.target ?? null, room: after });
  }
}
