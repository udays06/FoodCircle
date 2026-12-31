const environment = require('../config/environment');
const { AUTH_COOKIE_NAME } = require('../utils/jwt');
const AppError = require('../utils/AppError');

const STATE_CHANGING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * Defense-in-depth CSRF Origin verification for cookie-authenticated mutations.
 * - Allows safe methods (GET/HEAD/OPTIONS).
 * - Allows requests without an Origin header (non-browser API clients / tests).
 * - Allows explicit Bearer-token requests without auth cookies.
 * - Rejects state-changing browser requests carrying cookies from untrusted Origins.
 */
function csrfOriginCheck(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const hasAuthCookie = Boolean(req.cookies && req.cookies[AUTH_COOKIE_NAME]);
  if (!hasAuthCookie) {
    return next();
  }

  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const allowed = environment.allowedOrigins.some(
    (allowedOrigin) => allowedOrigin.replace(/\/+$/, '') === normalizedOrigin
  );

  if (!allowed) {
    return next(
      new AppError('Cross-origin state-changing request rejected.', 403)
    );
  }

  return next();
}

module.exports = {
  csrfOriginCheck,
};
