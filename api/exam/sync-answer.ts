import { readSessionFromRequest, resolveActorUserId } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import { syncAnswerService } from '../_lib/services.js';

export default withApiHandler(['POST'], 'no-store', async (req, res) => {
  const session = readSessionFromRequest(req);
  const actorUserId = session?.uid ?? resolveActorUserId(req);
  const result = await syncAnswerService(
    req.body,
    session ? { actorUserId } : undefined
  );
  res.status(200).json(result);
});
