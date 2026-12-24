import { withApiHandler } from '../_lib/http.js';
import { updateProfileTrackService } from '../_lib/services.js';

export default withApiHandler(['PATCH'], 'no-store', async (req, res) => {
  const result = await updateProfileTrackService(req.body);
  res.status(200).json(result);
});
