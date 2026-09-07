import { HEALTH_V1 } from './contractContracts.js';

/**
 * Creates an Express-compatible liveness handler for GET /health.
 *
 * Returns 200 as soon as invoked (the process is alive and listening).
 * It does NOT check external dependencies. It answers only "is the
 * process alive?" — operational readiness is the /ready contract's job.
 *
 * @param {object} options
 * @param {string} options.service - Product identifier (e.g. 'auth', 'chatty').
 * @param {Function} [options.startTime] - Optional function returning process start epoch ms for uptime.
 * @returns {import('express').RequestHandler} - fn(req, res, next)
 */
export function createHealthHandler({ service, startTime }) {
  const start = typeof startTime === 'function' ? startTime : () => Date.now() - process.uptime() * 1000;
  const begunAt = start();

  return function healthHandler(_req, res) {
    res.status(200).json({
      ok: true,
      service,
      contract: HEALTH_V1,
      uptime_seconds: Math.floor((Date.now() - begunAt) / 1000),
    });
  };
}
