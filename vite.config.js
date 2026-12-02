import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import monkey from 'vite-plugin-monkey';

export default defineConfig({
  plugins: [
    react(),
    monkey({
      entry: 'src/main.jsx',
      userscript: {
        name: 'Torn Aid',
        namespace: 'https://github.com/VinceSeely/torn-aid',
        version: '0.1.0',
        description: 'Torn City companion: flight inventory planner using YATA foreign stock and Torn market values.',
        match: ['https://www.torn.com/*'],
        grant: ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue'],
        connect: ['yata.yt', 'api.torn.com', 'ffscouter.com'],
        'run-at': 'document-end',
      },
      build: {
        fileName: 'torn-aid.user.js',
      },
    }),
  ],
});
