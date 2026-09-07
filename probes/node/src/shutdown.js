/**
 * Registers SIGTERM/SIGINT handlers for graceful shutdown.
 *
 * On signal: sets ready=false (the product's /ready handler should reflect
 * this), then closes the server, draining in-flight requests up to
 * drainTimeoutMs, then runs onShutdown, then exits with exitCode.
 *
 * @param {object} opts
 * @param {import('node:http').Server} opts.server
 * @param {any} [opts.app] - Optional app object with a `serverReady` flag the
 *   product toggles so /ready begins returning 503 immediately.
 * @param {number} [opts.drainTimeoutMs=10000]
 * @param {Function} [opts.onShutdown] - Async cleanup (close DB, lifecycle, etc).
 * @param {number} [opts.exitCode=0]
 * @returns {{ close: () => void }} - Call close() in tests to remove handlers.
 */
export function createGracefulShutdown({ server, app, drainTimeoutMs = 10000, onShutdown, exitCode = 0 }) {
  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;

    // Immediately flip readiness so health endpoints /ready return 503.
    if (app && 'serverReady' in app) {
      app.serverReady = false;
    }

    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }

    const drain = new Promise((resolve) => {
      server.close(() => resolve());
      setTimeout(() => resolve(), drainTimeoutMs);
    });
    await drain;

    try {
      if (typeof onShutdown === 'function') await onShutdown();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[start-probes] onShutdown error during ${signal}:`, err);
    }

    process.exit(exitCode);
  }

  const onSig = (signal) => {
    shutdown(signal).catch((err) => {
      // eslint-disable-next-line no-console
      console.error(`[start-probes] shutdown failed on ${signal}:`, err);
      process.exit(1);
    });
  };

  process.on('SIGTERM', onSig);
  process.on('SIGINT', onSig);

  return {
    close() {
      process.removeListener('SIGTERM', onSig);
      process.removeListener('SIGINT', onSig);
    },
  };
}
