import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Runs the real collector script against a local stand-in for YATA.
function serve(body, status = 200) {
  const server = createServer((req, res) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const collect = (url, file) =>
  new Promise((resolve) => {
    import('node:child_process').then(({ execFile }) =>
      execFile('node', ['scripts/collect-stock.mjs', file], { env: { ...process.env, YATA_URL: url } }, (err, stdout) => resolve({ code: err?.code ?? 0, stdout })),
    );
  });

const payload = (t, q) => ({ stocks: { mex: { update: t, stocks: [{ id: 1, name: 'Plush', quantity: q, cost: 10 }] }, cay: { update: 0, stocks: [] } }, timestamp: t });

test('adds each update to the file and keeps the earlier ones', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'collect-')), 'h.json');
  let server = await serve(payload(1_700_000_000, 50));
  const url = () => `http://127.0.0.1:${server.address().port}/`;
  assert.equal((await collect(url(), file)).code, 0);
  server.close();
  server = await serve(payload(1_700_003_600, 30));
  const second = await collect(url(), file);
  server.close();
  assert.equal(second.code, 0);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).mex[1], [[1_700_000_000, 50], [1_700_003_600, 30]]);
  assert.match(second.stdout, /Recorded 1 countries/);
});

test('a YATA failure is a warning and leaves the file untouched', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'collect-')), 'h.json');
  writeFileSync(file, '{"mex":{"1":[[1,2]]}}');
  const server = await serve('nope', 500);
  const res = await collect(`http://127.0.0.1:${server.address().port}/`, file);
  server.close();
  assert.equal(res.code, 0);
  assert.match(res.stdout, /::warning::YATA answered HTTP 500/);
  assert.equal(readFileSync(file, 'utf8'), '{"mex":{"1":[[1,2]]}}');
});

test('an unexpected answer is a warning too', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'collect-')), 'h.json');
  const server = await serve({ hello: 'world' });
  const res = await collect(`http://127.0.0.1:${server.address().port}/`, file);
  server.close();
  assert.match(res.stdout, /unexpected answer/);
});
