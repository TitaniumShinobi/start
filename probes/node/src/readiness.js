import { READINESS_V1 } from './contractContracts.js';

/**
 * Creates an Express-compatible operational readiness handler for GET /ready.
 *
 * The handler serves the most recently computed readiness snapshot and FAILS
 * CLOSED (503) if that snapshot is stale (older than leaseSeconds). Call
 * `api.refresh()` on your own cadence (e.g. a background ticker, or the tail
 * of your init sequence) so the snapshot the handler serves never outlives its
 * lease. Before the first successful refresh the handler always returns 503,
 * so a product can never advertise ready before initialization completes.
 *
 * `readChecks()` must return an object mapping subsystem name -> boolean, e.g.
 * `{ db: true, vault: true }`. It must not throw on not-ready.
 *
 * ATOMIC: ready is true ONLY when every check returns true.
 * FAILS CLOSED: on any probe error, empty checks, or stale lease -> 503.
 * NEVER true before init: refresh() must be called only after init completes;
 * before that, readChecks() should return unready values.
 *
 * @param {object} options
 * @param {string} options.service - Product identifier.
 * @param {() => (Record<string, boolean> | Promise<Record<string, boolean>>)} options.readChecks
 * @param {number} [options.leaseSeconds=30] - Max age of a served snapshot.
 * @param {() => number} [options.now] - Injectable clock returning ms (tests only).
 * @returns {{ handler: import('express').RequestHandler, refresh: () => Promise<boolean> }}
 */
export function createReadinessHandler({ service, readChecks, leaseSeconds = 30, now = Date.now }) {
  if (typeof readChecks !== 'function') {
    throw new TypeError('start-probes: createReadinessHandler requires readChecks function');
  }
  if (!Number.isFinite(leaseSeconds) || leaseSeconds < 1) {
    throw new TypeError('start-probes: leaseSeconds must be a positive integer');
  }

  let snapshot = null; // { ready, checks, solvedAt }
  let initialized = false;

  async function refresh() {
    const fresh = await readChecks();
    const allReady = Object.values(fresh).every(Boolean) && Object.keys(fresh).length > 0;
    initialized = initialized || allReady;
    snapshot = { ready: allReady && initialized, checks: fresh, solvedAt: now() };
    return snapshot.ready;
  }

  async function handler(_req, res) {
    try {
      const stale = !snapshot || now() - snapshot.solvedAt > leaseSeconds * 1000;
      const ready = !!snapshot && snapshot.ready && !stale;
      const checks = snapshot?.checks ?? {};
      const body = {
        ready,
        service,
        contract: READINESS_V1,
        checks,
        lease_seconds: leaseSeconds,
        timestamp: new Date().toISOString(),
      };
      return res.status(ready ? 200 : 503).json(body);
    } catch (err) {
      // Fail closed on any probe/serialize error.
      return res.status(503).json({
        ready: false,
        service,
        contract: READINESS_V1,
        error: String(err?.message || err),
        timestamp: new Date().toISOString(),
      });
    }
  }

  return { handler, refresh };
}
