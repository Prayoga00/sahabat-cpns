import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import analyticsHandler from './analytics/[attemptId].js';
import drillingHandler from './drilling/index.js';
import examStartHandler from './exam/start.js';
import examSubmitHandler from './exam/submit.js';
import examSyncHandler from './exam/sync-answer.js';
import formationsHandler from './formations/index.js';
import formationsPinHandler from './formations/pin.js';
import healthHandler from './health.js';
import materialsHandler from './materials/index.js';
import packagesHandler from './packages/index.js';
import profileTrackHandler from './profile/track.js';
import regulationsHandler from './regulations.js';

const PORT = Number(process.env.API_PORT ?? 3001);

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function adaptResponse(nodeRes: ServerResponse): VercelResponse {
  let statusCode = 200;
  const wrapped = {
    status(code: number) {
      statusCode = code;
      return wrapped;
    },
    setHeader(name: string, value: string | string[]) {
      nodeRes.setHeader(name, value);
      return wrapped;
    },
    json(data: unknown) {
      nodeRes.statusCode = statusCode;
      nodeRes.setHeader('Content-Type', 'application/json; charset=utf-8');
      nodeRes.end(JSON.stringify(data));
      return wrapped;
    },
    end(chunk?: unknown) {
      nodeRes.statusCode = statusCode;
      nodeRes.end(chunk);
      return wrapped;
    },
  };
  return wrapped as unknown as VercelResponse;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = url.pathname;
  const query: Record<string, string | string[]> = {};
  for (const [k, v] of url.searchParams.entries()) {
    const existing = query[k];
    if (existing === undefined) {
      query[k] = v;
    } else if (Array.isArray(existing)) {
      existing.push(v);
    } else {
      query[k] = [existing, v];
    }
  }

  const body = await readJsonBody(req);
  const adaptedRes = adaptResponse(res);

  const routes: Record<string, (rq: VercelRequest, rs: VercelResponse) => Promise<void> | void> = {
    '/api/health': healthHandler,
    '/api/auth': profileTrackHandler,
    '/api/regulations': regulationsHandler,
    '/api/profile/track': profileTrackHandler,
    '/api/materials': materialsHandler,
    '/api/exam/start': examStartHandler,
    '/api/exam/sync-answer': examSyncHandler,
    '/api/exam/submit': examSubmitHandler,
    '/api/formations': formationsHandler,
    '/api/formations/pin': formationsPinHandler,
    '/api/packages': packagesHandler,
    '/api/drilling': drillingHandler,
  };

  const packageResourceRoutes: Record<string, string> = {
    '/api/create-transaction': 'create-transaction',
    '/api/payment-webhook': 'payment-webhook',
    '/api/entitlements': 'entitlements',
    '/api/transactions': 'transactions',
    '/api/unlock-package': 'unlock-package',
  };
  if (packageResourceRoutes[pathname]) {
    query.resource = packageResourceRoutes[pathname];
    routes[pathname] = packagesHandler;
  }

  let handler = routes[pathname];
  if (!handler && pathname.startsWith('/api/analytics/')) {
    const attemptId = pathname.slice('/api/analytics/'.length);
    if (attemptId) {
      query.attemptId = decodeURIComponent(attemptId);
      handler = analyticsHandler;
    }
  }

  if (!handler) {
    adaptedRes.status(404).json({
      error: { code: 'NOT_FOUND', message: `Endpoint ${pathname} tidak ditemukan` },
    });
    return;
  }

  const adaptedReq = {
    method: req.method,
    headers: req.headers,
    query,
    body,
  } as unknown as VercelRequest;

  await handler(adaptedReq, adaptedRes);
});

server.listen(PORT, () => {
  console.log(`Sahabat CPNS local API server listening on http://localhost:${PORT}`);
});
