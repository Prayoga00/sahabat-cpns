import { getExamCache } from './_lib/cache.js';
import { withApiHandler } from './_lib/http.js';
import { getRepository } from './_lib/repository.js';

export default withApiHandler(['GET'], 'no-store', async (_req, res) => {
  const [repo, cache] = await Promise.all([getRepository(), Promise.resolve(getExamCache())]);
  res.status(200).json({
    status: 'ok',
    service: 'sahabat-cpns-api',
    databaseMode: repo.mode,
    cacheBackend: cache.backend,
    timestamp: new Date().toISOString(),
  });
});
