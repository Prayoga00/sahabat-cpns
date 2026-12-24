import { withApiHandler } from '../_lib/http.js';
import { syncAnswerService } from '../_lib/services.js';

export default withApiHandler(['POST'], 'no-store', async (req, res) => {
  const result = await syncAnswerService(req.body);
  res.status(200).json(result);
});
