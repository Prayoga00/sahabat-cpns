import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import { withApiHandler } from '../_lib/http.js';
import { getPackagesService, listAttemptsService } from '../_lib/services.js';

export default withApiHandler(['GET'], 'no-store', async (req, res) => {
  const resource = typeof req.query.resource === 'string' ? req.query.resource : '';
  const userId =
    typeof req.query.userId === 'string' && req.query.userId.trim()
      ? req.query.userId.trim()
      : DEMO_USER_ID;

  if (resource === 'attempts') {
    const payload = await listAttemptsService(userId);
    res.status(200).json(payload);
    return;
  }

  const payload = await getPackagesService();
  res.status(200).json(payload);
});
