import { withApiHandler } from '../_lib/http.js';
import { getFormationsService } from '../_lib/services.js';

export default withApiHandler(['GET'], 'edge-catalog', async (req, res) => {
  const payload = await getFormationsService(req.query as Record<string, unknown>);
  res.status(200).json(payload);
});
