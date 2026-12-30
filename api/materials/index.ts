import type { TestCategory } from '../../src/types/domain.js';
import { readSessionFromRequest } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import { getMaterialsService } from '../_lib/services.js';

export default withApiHandler(['GET'], 'no-store', async (req, res) => {
  const rawCat = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
  const category =
    rawCat === 'TWK' || rawCat === 'TIU' || rawCat === 'TKP'
      ? (rawCat as TestCategory)
      : undefined;
  const topicSlug =
    typeof req.query.topicSlug === 'string' ? req.query.topicSlug : undefined;

  const session = readSessionFromRequest(req);
  const queryUserId =
    typeof req.query.userId === 'string' ? req.query.userId : undefined;
  const actorUserId = session?.uid ?? queryUserId;

  const payload = await getMaterialsService(
    { category, topicSlug },
    actorUserId ? { actorUserId } : { lockTiuWhenAnonymous: true }
  );
  res.status(200).json(payload);
});
