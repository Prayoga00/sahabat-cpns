import {
  clearSessionCookie,
  readSessionFromRequest,
  resolveActorUserId,
  setSessionCookie,
} from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import {
  DomainApiError,
  forgotPasswordService,
  getAuthSessionService,
  getProfileService,
  loginAuthService,
  loginDemoAuthService,
  registerAuthService,
  updateProfileTrackService,
} from '../_lib/services.js';

export default withApiHandler(
  ['GET', 'PATCH', 'POST'],
  'no-store',
  async (req, res) => {
    if (req.method === 'GET') {
      const action =
        typeof req.query.action === 'string' ? req.query.action : '';
      const isAuthSessionCheck =
        action === 'session' || req.url?.startsWith('/api/auth');

      if (isAuthSessionCheck) {
        const session = readSessionFromRequest(req);
        const sessionState = await getAuthSessionService(session?.uid ?? null);
        res.status(200).json(sessionState);
        return;
      }

      const fallbackId =
        typeof req.query.userId === 'string' && req.query.userId.trim()
          ? req.query.userId.trim()
          : undefined;
      const userId = resolveActorUserId(req, fallbackId);
      const result = await getProfileService(userId);
      res.status(200).json(result);
      return;
    }

    if (req.method === 'POST') {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const action = typeof body.action === 'string' ? body.action : '';

      if (action === 'register') {
        const authResult = await registerAuthService(body);
        setSessionCookie(req, res, {
          uid: authResult.user.id,
          email: authResult.user.email,
        });
        res.status(201).json(authResult);
        return;
      }

      if (action === 'login') {
        const authResult = await loginAuthService(body);
        setSessionCookie(req, res, {
          uid: authResult.user.id,
          email: authResult.user.email,
        });
        res.status(200).json(authResult);
        return;
      }

      if (action === 'demo') {
        const authResult = await loginDemoAuthService();
        setSessionCookie(req, res, {
          uid: authResult.user.id,
          email: authResult.user.email,
        });
        res.status(200).json(authResult);
        return;
      }

      if (action === 'logout') {
        clearSessionCookie(req, res);
        res.status(200).json({ ok: true, authenticated: false });
        return;
      }

      if (action === 'forgot') {
        const proto = req.headers?.['x-forwarded-proto'];
        const host = req.headers?.host;
        const redirectTo =
          typeof host === 'string' && host
            ? `${typeof proto === 'string' && proto.includes('https') ? 'https' : 'http'}://${host}/app/index.html#/login`
            : undefined;
        const result = await forgotPasswordService(body, redirectTo);
        res.status(200).json(result);
        return;
      }

      throw new DomainApiError(
        400,
        'VALIDATION_ERROR',
        `Aksi autentikasi tidak dikenal: ${action || 'kosong'}`
      );
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const actorUserId = resolveActorUserId(
      req,
      typeof body.userId === 'string' ? body.userId : undefined
    );
    const result = await updateProfileTrackService({
      ...body,
      userId: actorUserId,
    });
    res.status(200).json(result);
  }
);
