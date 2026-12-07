import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const isStatic = mode === 'static';

  return {
    base: './',
    resolve: {
      alias: {
        '@mode': path.resolve(here, isStatic ? 'src/lib/modes/local' : 'src/lib/modes/remote'),
      },
    },
    define: {
      __STATIC__: JSON.stringify(isStatic),
    },
    build: {
      target: 'es2022',
      outDir: isStatic ? 'docs' : 'dist',
      assetsInlineLimit: 0,
      cssTarget: 'chrome110',
      sourcemap: false,
    },
    server: {
      host: '127.0.0.1',
      port: 5178,
      proxy: {
        '/api': { target: 'http://127.0.0.1:8080', changeOrigin: false },
      },
    },
  };
});
