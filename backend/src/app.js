const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const environment = require('./config/environment');
const apiRoutes = require('./routes');
const requestLogger = require('./middleware/requestLogger');
const { createRateLimiter } = require('./middleware/rateLimit');
const { csrfOriginCheck } = require('./middleware/csrfOrigin');
const notFoundHandler = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const { sendSuccess } = require('./utils/response');

const app = express();

app.disable('x-powered-by');
if (environment.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (environment.nodeEnv === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Enable CORS for allowed client origins
app.use(
  cors({
    origin: environment.allowedOrigins,
    credentials: true,
  })
);

// HTTP request logging
app.use(requestLogger);

// General API rate limit (health check excluded)
const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: environment.nodeEnv === 'test' ? 1000 : 200,
  message: 'Too many API requests from this IP. Please slow down.',
  skip: (req) => req.path === '/v1/health',
});
app.use('/api', apiRateLimiter);

// Body parsers & cookie parser
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Defense-in-depth CSRF Origin verification for cookie-authenticated mutations
app.use('/api', csrfOriginCheck);

// Serve uploaded donation images
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Root welcome endpoint
app.get('/', (req, res) => {
  return sendSuccess(res, 200, 'Surplus Food Donation & NGO Coordination System API', {
    version: 'v1',
    status: 'online',
    healthCheck: '/api/v1/health',
  });
});

// Mount modular versioned API routes under /api (/api/v1/...)
app.use('/api', apiRoutes);

// 404 Handler for undefined routes
app.use(notFoundHandler);

// Centralized error handler
app.use(errorHandler);

module.exports = app;
