const logger = require('../utils/logger');

const SLOW_REQUEST_THRESHOLD_MS = Number(process.env.SLOW_REQUEST_MS) || 1000;

/**
 * Middleware to log every incoming HTTP request, attach X-Response-Time,
 * and flag slow responses (> SLOW_REQUEST_THRESHOLD_MS).
 */
function requestLogger(req, res, next) {
  const startTime = Date.now();

  const originalWriteHead = res.writeHead;
  res.writeHead = function (...args) {
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${Date.now() - startTime}ms`);
    }
    return originalWriteHead.apply(this, args);
  };

  res.on('finish', () => {
    const durationMs = Date.now() - startTime;
    logger.http(req.method, req.originalUrl, res.statusCode, durationMs);
    if (durationMs >= SLOW_REQUEST_THRESHOLD_MS) {
      logger.warn(
        `Slow request detected (${durationMs}ms >= ${SLOW_REQUEST_THRESHOLD_MS}ms): ${req.method} ${req.originalUrl}`
      );
    }
  });

  next();
}

module.exports = requestLogger;
