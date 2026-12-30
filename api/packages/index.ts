import { resolveActorUserId } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import {
  createTransactionService,
  DomainApiError,
  getEntitlementsService,
  getPackagesService,
  listAttemptsService,
  processPaymentWebhookService,
  unlockTryoutPackageService,
} from '../_lib/services.js';

function resolveResource(req: { query: Record<string, unknown>; body?: unknown }): string {
  if (typeof req.query.resource === 'string' && req.query.resource.trim()) {
    return req.query.resource.trim();
  }
  const body =
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  if (typeof body.resource === 'string' && body.resource.trim()) {
    return body.resource.trim();
  }
  return '';
}

export default withApiHandler(['GET', 'POST'], 'no-store', async (req, res) => {
  const resource = resolveResource(req);

  if (req.method === 'POST') {
    const body =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

    if (resource === 'payment-webhook') {
      const rawSig = req.headers['x-signature'];
      const headerSig = Array.isArray(rawSig) ? rawSig[0] : rawSig;
      const payload = await processPaymentWebhookService(body, headerSig);
      res.status(200).json(payload);
      return;
    }

    const userId = resolveActorUserId(
      req,
      typeof body.userId === 'string' ? body.userId : undefined
    );

    if (resource === 'create-transaction') {
      const payload = await createTransactionService({ ...body, userId });
      res.status(200).json(payload);
      return;
    }

    if (resource === 'unlock-package') {
      const payload = await unlockTryoutPackageService({ ...body, userId });
      res.status(200).json(payload);
      return;
    }

    throw new DomainApiError(400, 'VALIDATION_ERROR', `Aksi POST packages tidak dikenal: ${resource}`);
  }

  if (resource === 'entitlements') {
    const userId = resolveActorUserId(
      req,
      typeof req.query.userId === 'string' ? req.query.userId : undefined
    );
    const payload = await getEntitlementsService(userId);
    res.status(200).json(payload);
    return;
  }

  if (resource === 'transactions') {
    const userId = resolveActorUserId(
      req,
      typeof req.query.userId === 'string' ? req.query.userId : undefined
    );
    const payload = await getEntitlementsService(userId);
    res.status(200).json({ transactions: payload.transactions });
    return;
  }

  if (resource === 'attempts') {
    const userId = resolveActorUserId(
      req,
      typeof req.query.userId === 'string' ? req.query.userId : undefined
    );
    const payload = await listAttemptsService(userId);
    res.status(200).json(payload);
    return;
  }

  const payload = await getPackagesService();
  res.status(200).json(payload);
});
