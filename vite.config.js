import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import monkey from 'vite-plugin-monkey';

// CI sets these when publishing to a gist, so Tampermonkey can install and auto-update from it:
//   TORN_AID_GIST_BASE: the gist's raw folder URL, https://gist.githubusercontent.com/<user>/<id>/raw
//   TORN_AID_VERSION:   a version that rises on every release (Tampermonkey only updates to a higher one)
const gistBase = process.env.TORN_AID_GIST_BASE?.replace(/\/$/, '');
const version = process.env.TORN_AID_VERSION || '0.1.0';
const FILE = 'torn-aid.user.js';
const META = 'torn-aid.meta.js';

const historyUrl = gistBase ? `${gistBase}/stock-history.json` : '';

export default defineConfig({
  // The shared stock history file the hourly collector writes; empty in a local build, which then only keeps its own.
  define: { __TORN_AID_HISTORY_URL__: JSON.stringify(historyUrl) },
  plugins: [
    react(),
    monkey({
      entry: 'src/main.jsx',
      userscript: {
        name: 'Torn Aid',
        namespace: 'https://github.com/VinceSeely/torn-aid',
        version,
        description: 'Torn City companion: flight planner, war targets with fair fight, hospital alerts, war bar, chain targets and chain timer.',
        match: ['https://www.torn.com/*'],
        grant: ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue'],
        connect: ['yata.yt', 'api.torn.com', 'ffscouter.com', ...(gistBase ? ['gist.githubusercontent.com'] : [])],
        'run-at': 'document-end',
        ...(gistBase && { downloadURL: `${gistBase}/${FILE}`, updateURL: `${gistBase}/${META}` }),
      },
      build: {
        fileName: FILE,
        metaFileName: META,
      },
    }),
  ],
});
