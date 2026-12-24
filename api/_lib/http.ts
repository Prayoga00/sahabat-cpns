import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { ApiErrorResponse } from '../../src/types/api.js';
import { DomainApiError } from './services.js';

export type CachePolicy = 'no-store' | 'edge-catalog';

export function applyStandardHeaders(res: VercelResponse, policy: CachePolicy): void {
  if (policy === 'edge-catalog') {
    res.setHeader(
      'Cache-Control',
      'public, s-maxage=3600, stale-while-revalidate=86400'
    );
  } else {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function withApiHandler(
  allowedMethods: string[],
  cachePolicy: CachePolicy,
  handler: (req: VercelRequest, res: VercelResponse) => Promise<void>
) {
  return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
    applyStandardHeaders(res, cachePolicy);

    const method = req.method?.toUpperCase() ?? 'GET';
    if (method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (!allowedMethods.includes(method)) {
      res.status(405).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: `Method ${method} tidak diizinkan untuk endpoint ini`,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof DomainApiError) {
        res.status(err.statusCode).json({
          error: {
            code: err.code,
            message: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
          },
        } satisfies ApiErrorResponse);
        return;
      }

      console.error('Unhandled API Error:', err);
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Terjadi kesalahan internal pada server',
        },
      } satisfies ApiErrorResponse);
    }
  };
}
