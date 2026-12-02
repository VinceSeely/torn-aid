// Verifies the built userscript has the headers Tampermonkey needs to run it.
// Usage: node scripts/check-userscript.mjs [path-to-user.js]
import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'dist/torn-aid.user.js';
const source = readFileSync(path, 'utf8');

const header = source.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
if (!header) {
  console.error(`FAIL: ${path} has no ==UserScript== header`);
  process.exit(1);
}

const block = header[1];
const required = [
  ['@name', /@name\s+Torn Aid/],
  ['@match torn.com', /@match\s+https:\/\/www\.torn\.com\//],
  ['@grant GM_xmlhttpRequest', /@grant\s+GM_xmlhttpRequest/],
  ['@grant GM_getValue', /@grant\s+GM_getValue/],
  ['@grant GM_setValue', /@grant\s+GM_setValue/],
  ['@connect yata.yt', /@connect\s+yata\.yt/],
  ['@connect api.torn.com', /@connect\s+api\.torn\.com/],
  ['@connect ffscouter.com', /@connect\s+ffscouter\.com/],
];

const missing = required.filter(([, re]) => !re.test(block)).map(([label]) => label);
if (missing.length) {
  console.error(`FAIL: ${path} header is missing: ${missing.join(', ')}`);
  process.exit(1);
}

// Update links only work as a pair: Tampermonkey checks @updateURL, then installs from @downloadURL.
const hasUpdate = /@updateURL\s+https:\/\//.test(block);
const hasDownload = /@downloadURL\s+https:\/\//.test(block);
if (hasUpdate !== hasDownload) {
  console.error(`FAIL: ${path} has only one of @updateURL and @downloadURL`);
  process.exit(1);
}

// A build that points at the gist reads its shared stock history from there, which needs permission.
if (hasDownload && !/@connect\s+gist\.githubusercontent\.com/.test(block)) {
  console.error(`FAIL: ${path} is published to a gist but lacks @connect gist.githubusercontent.com`);
  process.exit(1);
}

// Guard against the bundle accidentally calling fetch directly. Requests must go through GM_xmlhttpRequest.
if (/\bfetch\(\s*['"`]https?:\/\/(yata\.yt|api\.torn\.com|ffscouter\.com)/.test(source)) {
  console.error(`FAIL: ${path} calls fetch() on an external API; use GM_xmlhttpRequest so @connect applies`);
  process.exit(1);
}

console.log(`OK: ${path} has a valid userscript header (${required.length} checks)`);
