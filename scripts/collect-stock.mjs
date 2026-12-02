// Fetches YATA's foreign stock export once and adds it to the shared history file.
// Usage: node scripts/collect-stock.mjs <path to stock-history.json>
// Run hourly by .github/workflows/collect-stock.yml. YATA rebuilds that export at most once an hour, so asking more
// often would only see the same data. A YATA problem is reported as a warning and leaves the file alone.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { recordObservations } from '../src/stock/history.js';

const file = process.argv[2];
if (!file) {
  console.error('usage: collect-stock.mjs <history.json>');
  process.exit(2);
}

const YATA_URL = process.env.YATA_URL || 'https://yata.yt/api/v1/travel/export/';
const KEEP = { keepS: 14 * 24 * 3600, maxPoints: 400 }; // the shared file keeps longer than a browser does

function warn(message) {
  console.log(`::warning::${message}`);
  process.exit(0);
}

let payload;
try {
  // A plain, honest user agent: this is one automated request an hour.
  const res = await fetch(YATA_URL, { headers: { 'User-Agent': 'torn-aid-stock-collector (hourly)', Accept: 'application/json' } });
  if (!res.ok) warn(`YATA answered HTTP ${res.status}; nothing recorded this hour.`);
  payload = await res.json();
} catch (err) {
  warn(`Could not reach YATA (${err.message}); nothing recorded this hour.`);
}
if (!payload || typeof payload.stocks !== 'object' || payload.stocks === null) warn('YATA sent an unexpected answer; nothing recorded.');

let history = {};
if (existsSync(file)) {
  try {
    history = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    console.log('::warning::The existing history file could not be read; starting it again.');
  }
}

const next = recordObservations(history, payload.stocks, KEEP);
const countries = Object.entries(payload.stocks).filter(([, c]) => c?.update).length;
const points = Object.values(next).reduce((n, c) => n + Object.values(c).reduce((m, s) => m + s.length, 0), 0);
writeFileSync(file, JSON.stringify(next)); // compact: it is read by machines
console.log(`Recorded ${countries} countries; the file now holds ${points} points (${JSON.stringify(next).length} bytes).`);
