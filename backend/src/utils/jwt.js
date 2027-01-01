const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const environment = require('../config/environment');

const AUTH_COOKIE_NAME = 'auth_token';
const REFRESH_COOKIE_NAME = 'refresh_token';

/**
 * Sign a short/configurable JWT access token for an authenticated user.
 * @param {{ userId: string, role: string }} payload
 * @returns {string}
 */
function signToken(payload) {
  return jwt.sign(payload, environment.jwtSecret, {
    expiresIn: environment.jwtExpiresIn,
  });
}

/**
 * Verify and decode a JWT access token.
 * @param {string} token
 * @returns {object}
 */
function verifyToken(token) {
  return jwt.verify(token, environment.jwtSecret);
}

/**
 * Generate an unpredictable 256-bit opaque refresh token + its SHA-256 hash.
 * Only the hash is persisted in the database.
 */
function generateRefreshTokenPair() {
  const token = crypto.randomBytes(32).toString('hex');
  const hash = hashOpaqueToken(token);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  return { token, hash, expiresAt };
}

function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function getBaseCookieOptions() {
  const isProd = environment.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  };
}

/**
 * Attach JWT access token as an HTTP-only cookie.
 */
function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getBaseCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

/**
 * Attach opaque refresh token as a scoped HTTP-only cookie (sent only to /api/v1/auth).
 */
function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...getBaseCookieOptions(),
    path: '/api/v1/auth',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  });
}

/**
 * Clear authentication cookies on logout.
 */
function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, getBaseCookieOptions());
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...getBaseCookieOptions(),
    path: '/api/v1/auth',
  });
}

module.exports = {
  AUTH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  signToken,
  verifyToken,
  generateRefreshTokenPair,
  hashOpaqueToken,
  setAuthCookie,
  setRefreshCookie,
  clearAuthCookie,
};
