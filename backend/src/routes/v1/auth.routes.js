const express = require('express');
const authController = require('../../controllers/auth.controller');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth.middleware');
const { createRateLimiter } = require('../../middleware/rateLimit');
const environment = require('../../config/environment');
const {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require('../../validators/auth.validator');

const router = express.Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: environment.nodeEnv === 'test' ? 1000 : 20,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

// Public authentication endpoints
router.post('/register', authRateLimiter, validate({ body: registerSchema }), authController.register);
router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
router.post('/refresh', authRateLimiter, authController.refresh);
router.post('/logout', authController.logout);
router.post(
  '/forgot-password',
  authRateLimiter,
  validate({ body: forgotPasswordSchema }),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  authRateLimiter,
  validate({ body: resetPasswordSchema }),
  authController.resetPassword
);

// Protected profile endpoints
router.get('/me', authenticate, authController.getMe);
router.patch(
  '/me',
  authenticate,
  validate({ body: updateProfileSchema }),
  authController.updateMe
);

module.exports = router;
