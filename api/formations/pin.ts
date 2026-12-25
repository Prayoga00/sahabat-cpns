import { resolveActorUserId } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import {
  getPinnedFormationsService,
  pinFormationService,
  unpinFormationService,
} from '../_lib/services.js';

export default withApiHandler(['GET', 'POST', 'DELETE'], 'no-store', async (req, res) => {
  if (req.method === 'GET') {
    const userId = resolveActorUserId(
      req,
      typeof req.query.userId === 'string' ? req.query.userId : undefined
    );
    const result = await getPinnedFormationsService(userId);
    res.status(200).json(result);
    return;
  }

  if (req.method === 'DELETE') {
    const formationId =
      typeof req.query.formationId === 'string'
        ? req.query.formationId
        : (req.body as { formationId?: string } | undefined)?.formationId ?? '';
    const userId = resolveActorUserId(
      req,
      typeof req.query.userId === 'string'
        ? req.query.userId
        : (req.body as { userId?: string } | undefined)?.userId
    );
    const result = await unpinFormationService(formationId, userId);
    res.status(200).json(result);
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const userId = resolveActorUserId(
    req,
    typeof body.userId === 'string' ? body.userId : undefined
  );
  const result = await pinFormationService({ ...body, userId });
  res.status(200).json(result);
});
