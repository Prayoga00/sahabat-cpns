import { withApiHandler } from './_lib/http.js';
import { getRegulationsService } from './_lib/services.js';

export default withApiHandler(['GET'], 'edge-catalog', async (req, res) => {
  const fiscalYear = req.query.fiscalYear ? Number(req.query.fiscalYear) : 2026;
  const payload = await getRegulationsService(
    Number.isFinite(fiscalYear) ? fiscalYear : 2026
  );
  res.status(200).json(payload);
});
