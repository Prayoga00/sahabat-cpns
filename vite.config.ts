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
    res: { statusCode?: number; setHeader: (k: string, v: string) => void; end: () => void },
    next: () => void
  ) => {
    const rawUrl = req.url ?? '';
    const [rawPath, rawQuery] = rawUrl.split('?');
    const pathname = rawPath ?? '';
    const qs = rawQuery ? `?${rawQuery}` : '';

    if (pathname === '/privacy/' || pathname === '/terms/') {
      res.statusCode = 301;
      res.setHeader('Location', `${pathname.slice(0, -1)}${qs}`);
      res.end();
      return;
    }

    if (pathname === '/privacy') {
      req.url = `/privacy.html${qs}`;
    } else if (pathname === '/terms') {
      req.url = `/terms.html${qs}`;
    } else if (
      pathname === '/app' ||
      pathname === '/app/' ||
      (pathname.startsWith('/app/') && !pathname.includes('.'))
    ) {
      req.url = `/app/index.html${qs}`;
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

      // Untuk GitHub Pages subpath (/sahabat-cpns/), sediakan direktori clean URL /privacy/ dan /terms/
      const basePath = process.env.VITE_BASE_PATH || '/';
      if (basePath !== '/') {
        for (const page of ['privacy', 'terms'] as const) {
          const src = path.resolve(__dirname, `${page}.html`);
          if (!fs.existsSync(src)) continue;
          const html = fs
            .readFileSync(src, 'utf8')
            .replace(/<head>/i, `<head>\n  <base href="${basePath}">`);
          const dir = path.join(outDir, page);
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
        }
        const spaHtml = path.join(outDir, 'app/index.html');
        if (fs.existsSync(spaHtml)) {
          fs.copyFileSync(spaHtml, path.join(outDir, '404.html'));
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
