export const HEALTH_V1 = 'life-health/v1';
export const READINESS_V1 = 'life-readiness/v1';
export const CONTRACT_NAMES = {
  HEALTH_V1,
  READINESS_V1,
};

/**
 * Asserts an object conforms to the downstream /health response shape.
 * Throws on mismatch.
 * @param {any} body
 */
export function assertHealthShape(body) {
  if (!body || typeof body !== 'object') throw new Error('health body must be an object');
  if (typeof body.ok !== 'boolean') throw new Error('health body requires boolean ok');
  if (typeof body.service !== 'string') throw new Error('health body requires string service');
  if (body.contract !== HEALTH_V1) throw new Error('health body must declare contract life-health/v1');
}

/**
 * Asserts an object conforms to the downstream /ready response shape.
 * Throws on mismatch.
 * @param {any} body
 */
export function assertReadinessShape(body) {
  if (!body || typeof body !== 'object') throw new Error('readiness body must be an object');
  if (typeof body.ready !== 'boolean') throw new Error('readiness body requires boolean ready');
  if (typeof body.service !== 'string') throw new Error('readiness body requires string service');
  if (body.contract !== READINESS_V1) throw new Error('readiness body must declare contract life-readiness/v1');
}
