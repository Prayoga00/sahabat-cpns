import {
  clearSessionCookie,
  readSessionFromRequest,
  resolveActorUserId,
  setSessionCookie,
} from '../_lib/auth.js';
import { withApiHandler } from '../_lib/http.js';
import {
  DomainApiError,
  enrollMfaTotpService,
  exchangeGoogleOAuthService,
  forgotPasswordService,
  getAuthSessionService,
  getGoogleOAuthUrlService,
  getProfileService,
  loginAuthService,
  loginDemoAuthService,
  registerAuthService,
  unenrollMfaTotpService,
  updateProfileTrackService,
  verifyMfaTotpService,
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
        const sessionState = await getAuthSessionService(
          session
            ? {
                uid: session.uid,
                email: session.email,
                mfa: session.mfa,
                fid: session.fid,
                aal: session.aal,
              }
            : null
        );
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
        const { response, tokens } = await registerAuthService(body);
        setSessionCookie(req, res, {
          uid: response.user.id,
          email: response.user.email,
          at: tokens.accessToken,
          rt: tokens.refreshToken,
          aal: 'aal1',
        });
        res.status(201).json(response);
        return;
      }

      if (action === 'login') {
        const { response, userForCookie, tokens } = await loginAuthService(body);
        setSessionCookie(req, res, {
          uid: userForCookie.id,
          email: userForCookie.email,
          at: tokens.accessToken,
          rt: tokens.refreshToken,
          mfa: response.mfaRequired === true,
          fid: tokens.mfaFactorId ?? undefined,
          aal: 'aal1',
        });
        res.status(200).json(response);
        return;
      }

      if (action === 'demo') {
        const { response, tokens } = await loginDemoAuthService();
        setSessionCookie(req, res, {
          uid: response.user.id,
          email: response.user.email,
          at: tokens.accessToken,
          rt: tokens.refreshToken,
          aal: 'aal1',
        });
        res.status(200).json(response);
        return;
      }

      if (action === 'oauthGoogleUrl') {
        const result = await getGoogleOAuthUrlService({
          redirectTo: typeof body.redirectTo === 'string' ? body.redirectTo : undefined,
          codeChallenge:
            typeof body.codeChallenge === 'string' ? body.codeChallenge : undefined,
        });
        res.status(200).json(result);
        return;
      }

      if (action === 'oauthExchange') {
        const { response, userForCookie, tokens } = await exchangeGoogleOAuthService({
          authCode: typeof body.authCode === 'string' ? body.authCode : undefined,
          codeVerifier:
            typeof body.codeVerifier === 'string' ? body.codeVerifier : undefined,
          accessToken:
            typeof body.accessToken === 'string' ? body.accessToken : undefined,
          refreshToken:
            typeof body.refreshToken === 'string' ? body.refreshToken : undefined,
        });
        setSessionCookie(req, res, {
          uid: userForCookie.id,
          email: userForCookie.email,
          at: tokens.accessToken,
          rt: tokens.refreshToken,
          mfa: response.mfaRequired === true,
          fid: tokens.mfaFactorId ?? undefined,
          aal: 'aal1',
        });
        res.status(200).json(response);
        return;
      }

      if (action === 'mfaEnroll') {
        const session = readSessionFromRequest(req);
        if (!session || session.mfa) {
          throw new DomainApiError(
            401,
            'UNAUTHORIZED',
            'Silakan masuk ke akun Anda sebelum mengaktifkan Authenticator.'
          );
        }
        const enrolled = await enrollMfaTotpService({
          userId: session.uid,
          email: session.email,
          friendlyName:
            typeof body.friendlyName === 'string' ? body.friendlyName : undefined,
          accessToken: session.at,
          refreshToken: session.rt,
        });
        if (enrolled.accessToken) {
          setSessionCookie(req, res, {
            uid: session.uid,
            email: session.email,
            at: enrolled.accessToken,
            rt: enrolled.refreshToken ?? session.rt,
            aal: session.aal,
          });
        }
        res.status(200).json(enrolled.enroll);
        return;
      }

      if (action === 'mfaVerify') {
        const session = readSessionFromRequest(req);
        if (!session) {
          throw new DomainApiError(
            401,
            'UNAUTHORIZED',
            'Sesi login tidak ditemukan atau telah kedaluwarsa.'
          );
        }
        const factorId =
          typeof body.factorId === 'string' && body.factorId.trim()
            ? body.factorId.trim()
            : session.fid ?? '';
        const code = typeof body.code === 'string' ? body.code : '';
        const { response, tokens } = await verifyMfaTotpService({
          userId: session.uid,
          factorId,
          code,
          accessToken: session.at,
          refreshToken: session.rt,
        });
        setSessionCookie(req, res, {
          uid: response.user.id,
          email: response.user.email,
          at: tokens.accessToken ?? session.at,
          rt: tokens.refreshToken ?? session.rt,
          mfa: false,
          fid: factorId,
          aal: 'aal2',
        });
        res.status(200).json(response);
        return;
      }

      if (action === 'mfaUnenroll') {
        const session = readSessionFromRequest(req);
        if (!session || session.mfa) {
          throw new DomainApiError(
            401,
            'UNAUTHORIZED',
            'Sesi autentikasi tidak valid.'
          );
        }
        const factorId =
          typeof body.factorId === 'string' ? body.factorId.trim() : '';
        const result = await unenrollMfaTotpService({
          userId: session.uid,
          factorId,
        });
        setSessionCookie(req, res, {
          uid: session.uid,
          email: session.email,
          at: session.at,
          rt: session.rt,
          mfa: false,
          aal: 'aal1',
        });
        res.status(200).json(result);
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
