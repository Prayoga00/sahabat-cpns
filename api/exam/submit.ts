import { withApiHandler } from '../_lib/http.js';
import { submitExamService } from '../_lib/services.js';

export default withApiHandler(['POST'], 'no-store', async (req, res) => {
  const result = await submitExamService(req.body);
  res.status(200).json(result);
});
