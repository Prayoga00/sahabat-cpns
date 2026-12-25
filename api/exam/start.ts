import { resolveActorUserId } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import { startExamService } from '../_lib/services.js';

export default withApiHandler(['POST'], 'no-store', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const userId = resolveActorUserId(
    req,
    typeof body.userId === 'string' ? body.userId : undefined
  );
  const result = await startExamService({ ...body, userId });
  res.status(200).json(result);
});
