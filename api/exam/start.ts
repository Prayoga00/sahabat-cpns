import { withApiHandler } from '../_lib/http.js';
import { startExamService } from '../_lib/services.js';

export default withApiHandler(['POST'], 'no-store', async (req, res) => {
  const result = await startExamService(req.body);
  res.status(200).json(result);
});
