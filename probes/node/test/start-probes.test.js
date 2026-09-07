import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHealthHandler } from '../src/health.js';
import { createReadinessHandler } from '../src/readiness.js';
import { assertHealthShape, assertReadinessShape } from '../src/contractContracts.js';
import { createGracefulShutdown } from '../src/shutdown.js';

function fakeRes() {
  const state = { statusCode: null, body: null };
  return {
    state,
    status(code) { state.statusCode = code; return this; },
    json(body) { state.body = body; },
  };
}

test('createHealthHandler returns 200 with shape', () => {
  const h = createHealthHandler({ service: 'auth' });
  const res = fakeRes();
  h({}, res);
  assert.equal(res.state.statusCode, 200);
  assert.equal(res.state.body.ok, true);
  assert.equal(res.state.body.service, 'auth');
  assert.equal(res.state.body.contract, 'life-health/v1');
  assert.ok(Number.isFinite(res.state.body.uptime_seconds));
  assert.doesNotThrow(() => assertHealthShape(res.state.body));
});

test('createReadinessHandler fails closed when a check is false', async () => {
  const { handler, refresh } = createReadinessHandler({
    service: 'chatty',
    readChecks: async () => ({ vvault: true, db: false }),
  });
  await refresh();
  const res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 503);
  assert.equal(res.state.body.ready, false);
  assert.equal(res.state.body.contract, 'life-readiness/v1');
  assert.doesNotThrow(() => assertReadinessShape(res.state.body));
});

test('createReadinessHandler returns 200 only when all checks ready', async () => {
  const { handler, refresh } = createReadinessHandler({
    service: 'chatty',
    readChecks: async () => ({ vvault: true, db: true }),
  });
  await refresh();
  const res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 200);
  assert.equal(res.state.body.ready, true);
  assert.doesNotThrow(() => assertReadinessShape(res.state.body));
});

test('createReadinessHandler fails closed on empty checks (never init-ready prematurely)', async () => {
  const { handler, refresh } = createReadinessHandler({
    service: 'chatty',
    readChecks: async () => ({}),
  });
  await refresh();
  const res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 503);
  assert.equal(res.state.body.ready, false);
});

test('createReadinessHandler never reports ready before first refresh', async () => {
  const { handler } = createReadinessHandler({
    service: 'chatty',
    readChecks: async () => ({ db: true }),
  });
  const res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 503);
  assert.equal(res.state.body.ready, false);
});

test('createReadinessHandler propagates readChecks errors on refresh and serves 503 before any good snapshot', async () => {
  const { handler, refresh } = createReadinessHandler({
    service: 'chatty',
    readChecks: async () => { throw new Error('db unreachable'); },
  });
  // A background refresh failure surfaces loudly to the ticker caller.
  await assert.rejects(refresh(), /db unreachable/);
  // Serving with no valid snapshot ever refreshed always fails closed.
  const res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 503);
  assert.equal(res.state.body.ready, false);
});

test('createGracefulShutdown registers and removes handlers', () => {
  const handler = createGracefulShutdown({
    server: { close(){}, closeAllConnections(){}, once(){}, on(){}, listeners(){ return []; } },
    drainTimeoutMs: 1,
  });
  // Should not throw on creation; removal must work.
  assert.doesNotThrow(() => handler.close());
});

test('createReadinessHandler fails closed on a stale lease after init', async () => {
  let clock = 1_000_000;
  const { handler, refresh } = createReadinessHandler({
    service: 'chatty',
    readChecks: async () => ({ db: true }),
    leaseSeconds: 30,
    now: () => clock,
  });
  await refresh();
  let res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 200);
  assert.equal(res.state.body.ready, true);

  // Advancing far beyond the lease without re-refresh must fail closed.
  clock = 1_000_000 + 31_000;
  res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 503);
  assert.equal(res.state.body.ready, false);

  // A fresh refresh restores readiness.
  await refresh();
  res = fakeRes();
  await handler({}, res);
  assert.equal(res.state.statusCode, 200);
});
