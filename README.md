# start — LIFE Technology Startup/Runtime-Health Authority

`start/` is the small, tightly bounded repository that owns **ecosystem startup contracts** and **shared runtime-health primitives** for the LIFE Technology ecosystem. It is analogous to `auth/` as a standalone authority repository: it defines requirements and provides reusable primitives, but it does not contain product business logic, authentication, databases, migrations, builds, or product-specific supervision.

## What `start/` contains

| Directory | Purpose |
|-----------|---------|
| `contracts/` | Versioned, machine-readable JSON contracts: port registry, readiness, health, shutdown, dependency graph, env registry |
| `schemas/` | JSON Schema definitions that validate every contract file |
| `probes/node/` | `@life/start-probes` — ESM Node helpers (health/readiness/shutdown/port) |
| `probes/python/` | `start_probes` — Python helpers mirroring the Node API for Flask/WSGI products |
| `MIGRATION.md` | Per-product incremental adoption path (no disruptive migration) |

## Current scope (this iteration)

This repository is intentionally small. It currently provides:

1. **`contracts/readiness-v1.json`** — the operational-readiness contract every LIFE product that wants a probe must satisfy.
2. **`contracts/ports-v1.json`** — the ecosystem port registry, verified against actual repository source.
3. **`schemas/readiness-v1.schema.json`** and **`schemas/ports-v1.schema.json`** — schema validation.
4. **Node probes** — `@life/start-probes`: `createHealthHandler`, `createReadinessHandler`, `createGracefulShutdown`, `isPortAvailable`, `waitForPort`, `waitForDependencies`.
5. **Python probes** — `start_probes`: the same set for Python/Flask products.
6. **Contracts and tests** — unit tests validating schemas and probe behavior.

## Reading the contracts

### `/health` (liveness) vs `/ready` (operational readiness)

These are **two distinct endpoints with distinct semantics**:

- **`GET /health`** — liveness probe. Returns 200 as soon as the HTTP listener binds. It may be 200 while the product is still initializing. It answers the question "is this process alive?"
- **`GET /ready`** — operational readiness probe. Returns 503 until **all** initialization has completed, then 200. It MUST **fail closed**: it must never report ready before deferred init, DB pools, capability projections, or any internal subsystem finish. It answers "is this product ready to serve real traffic?"

A product may legitimately return `/health 200` while `/ready 503`. A product must **never** return `/ready 200` before init completes. Readiness snapshots use a lease that expires; once expired, readiness returns to 503.

### Probe API

**Node** (`@life/start-probes`, ESM):

```js
import { createHealthHandler, createReadinessHandler } from '@life/start-probes';

// Health: always 200, no dependencies, immediate.
app.get('/health', createHealthHandler({ service: 'auth' }));

// Readiness: { handler, refresh } — refresh-driven, fail-closed on stale.
const readiness = createReadinessHandler({ service: 'auth', readChecks: () => ({db: dbPool.ready}) });
app.get('/ready', readiness.handler);
// Call readiness.refresh() on your own cadence (e.g. background ticker, or tail of init).
```

**Python** (`start_probes`):

```python
from start_probes import health_handler, readiness_handler

app.add_url_rule("/health", "health", health_handler("auth"))

readiness = readiness_handler("auth", lambda: {"db": db_pool.ready}, lease_seconds=30)
app.add_url_rule("/ready", "ready", readiness.handler)
# Call readiness.refresh() periodically once init completes.
```

## How products adopt `start/` (summary)

Full detail in `MIGRATION.md`. The short version:

1. Implement `/health` matching `health-v1` shape.
2. Implement `/ready` matching `readiness-v1` (fail-closed).
3. Reference `contracts/ports-v1.json` instead of hardcoding ports.
4. Optionally use the shared probes instead of ad-hoc health checks.
5. Optionally add `createGracefulShutdown`.

Each step is independently testable and non-breaking. No product is required to adopt everything at once.

## Testing

```
# Node probes
cd probes/node
npm install
npm test

# Python probes
cd probes/python
python -m pytest
```

## Non-goals

- No product supervision, restart policy, or process manager implementation.
- No full-stack orchestrator (planned, not yet built).
- No auth, database, or migration code.
- No product business logic.
