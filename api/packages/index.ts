import { resolveActorUserId } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import { getPackagesService, listAttemptsService } from '../_lib/services.js';

export default withApiHandler(['GET'], 'no-store', async (req, res) => {
  const resource = typeof req.query.resource === 'string' ? req.query.resource : '';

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
