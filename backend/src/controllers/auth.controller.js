const authService = require('../services/auth.service');
const {
  REFRESH_COOKIE_NAME,
  setAuthCookie,
  setRefreshCookie,
  clearAuthCookie,
} = require('../utils/jwt');
const { sendSuccess } = require('../utils/response');

async function register(req, res, next) {
  try {
    const { user, token, refreshToken } = await authService.registerUser(req.body);
    setAuthCookie(res, token);
    if (refreshToken) setRefreshCookie(res, refreshToken);

    return sendSuccess(res, 201, 'Registration successful', {
      user,
      token,
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { user, token, refreshToken } = await authService.loginUser(req.body);
    setAuthCookie(res, token);
    if (refreshToken) setRefreshCookie(res, refreshToken);

    return sendSuccess(res, 200, 'Login successful', {
      user,
      token,
    });
  } catch (error) {
    return next(error);
  }
}

async function refresh(req, res, next) {
  try {
    const rawRefresh =
      req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
    const { user, token, refreshToken } = await authService.rotateRefreshToken(rawRefresh);
    setAuthCookie(res, token);
    setRefreshCookie(res, refreshToken);

    return sendSuccess(res, 200, 'Session refreshed successfully', {
      user,
      token,
    });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res) {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || null;
  if (rawRefresh) {
    await authService.revokeRefreshToken(rawRefresh).catch(() => {});
  }
  clearAuthCookie(res);
  return sendSuccess(res, 200, 'Logged out successfully', null);
}

async function getMe(req, res, next) {
  try {
    const user = await authService.getProfile(req.user.id);
    return sendSuccess(res, 200, 'User profile retrieved successfully', { user });
  } catch (error) {
    return next(error);
  }
}

async function updateMe(req, res, next) {
  try {
    const user = await authService.updateProfile(
      req.user.id,
      req.user.role,
      req.body
    );
    return sendSuccess(res, 200, 'Profile updated successfully', { user });
  } catch (error) {
    return next(error);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const result = await authService.requestPasswordReset(req.body.email);
    return sendSuccess(res, 200, result.message, result);
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const result = await authService.resetPassword(req.body);
    return sendSuccess(res, 200, result.message, null);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  updateMe,
  forgotPassword,
  resetPassword,
};
