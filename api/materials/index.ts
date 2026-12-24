import type { TestCategory } from '../../src/types/domain.js';
import { withApiHandler } from '../_lib/http.js';
import { getMaterialsService } from '../_lib/services.js';

export default withApiHandler(['GET'], 'edge-catalog', async (req, res) => {
  const rawCat = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
  const category =
    rawCat === 'TWK' || rawCat === 'TIU' || rawCat === 'TKP'
      ? (rawCat as TestCategory)
      : undefined;
  const topicSlug =
    typeof req.query.topicSlug === 'string' ? req.query.topicSlug : undefined;

  const payload = await getMaterialsService({ category, topicSlug });
  res.status(200).json(payload);
});
