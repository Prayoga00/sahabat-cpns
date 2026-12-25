import type { AnswerReviewFilter } from '../../src/types/api.js';
import { readSessionFromRequest, resolveActorUserId } from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import { DomainApiError, getAnalyticsService } from '../_lib/services.js';

const VALID_FILTERS = new Set<AnswerReviewFilter>([
  'ALL',
  'WRONG',
  'UNANSWERED',
  'TKP_BELOW_5',
]);

export default withApiHandler(['GET'], 'no-store', async (req, res) => {
  const session = readSessionFromRequest(req);
  const actorUserId = session?.uid ?? resolveActorUserId(req);
  const rawId = req.query.attemptId;
  const attemptId = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!attemptId) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'attemptId wajib disertakan');
  }

  const rawFilter =
    typeof req.query.filter === 'string'
      ? (req.query.filter.toUpperCase() as AnswerReviewFilter)
      : 'ALL';
  const filter: AnswerReviewFilter = VALID_FILTERS.has(rawFilter)
    ? rawFilter
    : 'ALL';

  const result = await getAnalyticsService(
    attemptId,
    filter,
    session ? { actorUserId } : undefined
  );
  res.status(200).json(result);
});
