import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import { withApiHandler } from '../_lib/http.js';
import { getProfileService, updateProfileTrackService } from '../_lib/services.js';

export default withApiHandler(['GET', 'PATCH'], 'no-store', async (req, res) => {
  if (req.method === 'GET') {
    const userId =
      typeof req.query.userId === 'string' && req.query.userId.trim()
        ? req.query.userId.trim()
        : DEMO_USER_ID;
    const result = await getProfileService(userId);
    res.status(200).json(result);
    return;
  }

  const result = await updateProfileTrackService(req.body);
  res.status(200).json(result);
});
