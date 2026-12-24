import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function appSpaFallbackPlugin(): Plugin {
  const rewriteMiddleware = (
    req: { url?: string },
    _res: unknown,
    next: () => void
  ) => {
    const rawUrl = req.url ?? '';
    const pathname = rawUrl.split('?')[0] ?? '';
    if (
      pathname === '/app' ||
      (pathname.startsWith('/app/') && !pathname.includes('.'))
    ) {
      req.url = '/app/index.html';
    }
    next();
  };

  return {
    name: 'sahabat-cpns-app-spa-fallback',
    configureServer(server) {
      server.middlewares.use(rewriteMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteMiddleware);
    },
  };
}

/**
 * Keeps the static landing & legal HTML pages untouched by Vite's SPA bundler
 * while copying them alongside public assets into dist/.
 */
function staticLandingHtmlPlugin(): Plugin {
  return {
    name: 'sahabat-cpns-static-landing-html',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      fs.mkdirSync(outDir, { recursive: true });
      for (const fileName of ['index.html', 'privacy.html', 'terms.html']) {
        const src = path.resolve(__dirname, fileName);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(outDir, fileName));
        }
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    tailwindcss(),
    appSpaFallbackPlugin(),
    staticLandingHtmlPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@api': path.resolve(__dirname, './api'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'app-assets',
    rollupOptions: {
      input: {
        app: path.resolve(__dirname, 'app/index.html'),
      },
    },
  },
});
