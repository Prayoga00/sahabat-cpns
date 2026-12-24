import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import { withApiHandler } from '../_lib/http.js';
import {
  abandonDrillingService,
  DomainApiError,
  getActiveDrillingService,
  getDrillingMetaService,
  getDrillingResultService,
  listDrillingHistoryService,
  startDrillingService,
  submitDrillingService,
  syncDrillingService,
  updateDrillingIndexService,
} from '../_lib/services.js';

export default withApiHandler(['GET', 'POST'], 'no-store', async (req, res) => {
  const userId =
    typeof req.query.userId === 'string' && req.query.userId.trim()
      ? req.query.userId.trim()
      : DEMO_USER_ID;

  if (req.method === 'GET') {
    const action = typeof req.query.action === 'string' ? req.query.action : 'meta';

    if (action === 'meta') {
      const payload = await getDrillingMetaService();
      res.status(200).json(payload);
      return;
    }

    if (action === 'active') {
      const payload = await getActiveDrillingService(userId);
      res.status(200).json(payload);
      return;
    }

    if (action === 'history') {
      const payload = await listDrillingHistoryService(userId);
      res.status(200).json(payload);
      return;
    }

    if (action === 'result') {
      const sessionId =
        typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : '';
      const payload = await getDrillingResultService(sessionId);
      res.status(200).json(payload);
      return;
    }

    throw new DomainApiError(400, 'VALIDATION_ERROR', `Aksi GET drilling tidak dikenal: ${action}`);
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'start') {
    const payload = await startDrillingService(body);
    res.status(200).json(payload);
    return;
  }

  if (action === 'sync') {
    const payload = await syncDrillingService(body);
    res.status(200).json(payload);
    return;
  }

  if (action === 'index') {
    const payload = await updateDrillingIndexService(body);
    res.status(200).json(payload);
    return;
  }

  if (action === 'abandon') {
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const payload = await abandonDrillingService(sessionId);
    res.status(200).json(payload);
    return;
  }

  if (action === 'submit') {
    const payload = await submitDrillingService(body);
    res.status(200).json(payload);
    return;
  }

  throw new DomainApiError(400, 'VALIDATION_ERROR', `Aksi POST drilling tidak dikenal: ${action}`);
});
