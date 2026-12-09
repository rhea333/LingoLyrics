import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    alias: {
      '@lingolyrics/song-map': fileURLToPath(
        new URL('../../packages/song-map/src/index.ts', import.meta.url),
      ),
    },
  },
});
