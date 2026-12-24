import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import { withApiHandler } from '../_lib/http.js';
import { pinFormationService, unpinFormationService } from '../_lib/services.js';

export default withApiHandler(['POST', 'DELETE'], 'no-store', async (req, res) => {
  if (req.method === 'DELETE') {
    const formationId =
      typeof req.query.formationId === 'string'
        ? req.query.formationId
        : (req.body as { formationId?: string } | undefined)?.formationId ?? '';
    const userId =
      typeof req.query.userId === 'string'
        ? req.query.userId
        : (req.body as { userId?: string } | undefined)?.userId ?? DEMO_USER_ID;
    const result = await unpinFormationService(formationId, userId);
    res.status(200).json(result);
    return;
  }

  const result = await pinFormationService(req.body);
  res.status(200).json(result);
});
