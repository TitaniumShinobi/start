# start/MIGRATION.md — Incremental Adoption Path

No disruptive migration. Every product adopts `start/` contract-by-contract on its own timeline.

## Step 0: Nothing changes

Products keep working exactly as they do today. `start/` is a new, standalone repository. Nothing references it yet.

## Step 1: Implement `/health` (liveness) — zero risk

| Product | Current `/health` | What to change |
|---------|-------------------|----------------|
| auth    | none or custom    | Return 200 immediately with `{ok, service, contract:"life-health/v1", uptime_seconds}` |
| chatty  | none              | Same |
| vvault  | none or custom    | Same |
| code    | none              | Same |
| quantum | none              | Same |
| cleanhouse | none or `/health` returns custom | Normalize to `life-health/v1` shape |
| mirage  | none              | Same |
| vxrunner | health_server.py returns raw status | Wrap in `life-health/v1` shape |

**Why safe**: `/health` is liveness — it answers "is this process alive?" No dependencies, no init checks, always 200. Adding or normalizing it changes no behavior.

**Verification**: `curl localhost:{port}/health` returns 200 with `ok:true`.

## Step 2: Implement `/ready` (operational readiness) — product-timed

Each product adds `/ready` only when its init sequence is complete enough that all critical subsystems can be checked atomically.

### auth

- Checks: `db_pool.ready` (once DB pool exists; auth is minimal today so may just be `true` once listening).
- Timing: after `app.listen()` or server bind.

### chatty

- Checks: `vvault.ok`, `db.ok`, `code.ok`, `quantum.ok`, `cleanhouse.ok` — only the ones actually needed to serve.
- Timing: after `serverReady` is true (server.js line 2409-2418). Must NOT predate `serverReady`.

### vvault

- Checks: `body_db`, `vault_db`, `door_valid` — the three core subsystems.
- Timing: after `POST /init` completes (vvault_web_server.py:15654-15656).

### code

- Checks: none beyond "Vite dev server is bound." (Vite handles its own init.)
- Timing: immediately after listener binds (strictPort: true — if port 2048 is occupied, Vite already fails).

### quantum

- Checks: none beyond listener bind. (Renderer is a Vite dev server.)
- Timing: after listener binds (dev.js:71-72, uses get-port).

### cleanhouse

- Checks: `db_pool.ready` (once async pool init completes; today cleanhouse has no explicit pool init — check if `server.py` exposes one).
- Timing: after listener binds (server.py:59,156-162).

### mirage

- Checks: none beyond listener bind.
- Timing: immediately after listener binds (server.js:7).

### vxrunner

- Checks: `capsules`, `brain_ok` — only the two critical paths.
- Timing: after `health_server.py` begins listening AND `brain.py:221` is initialized.

**Why safe**: `/ready` returns 503 by default until a product explicitly opts in by calling `refresh()`. A product that doesn't implement `/ready` simply returns 404 — same as today.

**Verification**: `curl localhost:{port}/ready` returns 503 while init is running, then 200 after init completes.

## Step 3: Adopt port registry (optional, non-breaking)

Replace hardcoded port values in product config with references to `contracts/ports-v1.json`. This is a documentation-only step today — no runtime dependency. Products can import the JSON and read `ports[productName].port` instead of hardcoding.

## Step 4: Use shared probe helpers (optional, non-breaking)

Replace ad-hoc health/readiness HTTP handlers with `@life/start-probes` (Node) or `start_probes` (Python). This is a code reduction step, not a behavior change.

## Step 5: Graceful shutdown (optional, non-breaking)

Wrap HTTP servers with `createGracefulShutdown()` to get consistent draining behavior (drain timeout, connection close, exit). Each product can independently opt in.

---

## Unresolved assumptions

These must be resolved before a product's readiness implementation is marked verified:

1. **quantum-renderer** uses `get-port` (dev.js:71-72) which may shift the port if 8173 is occupied at startup. If this happens, readiness cannot depend on a fixed port. Assumption: the port is stable enough for readiness probes. Resolve: document or pin the port.

2. **vxrunner-gateway** port 8080 sits in the same range as VVAULT backend port 8000. No actual conflict today (different bind addresses: vxrunner-gateway binds `0.0.0.0:8080`, VVAULT backend binds `0.0.0.0:8000`), but flagged for future reconciliation if bind addresses change.

3. **cleanhouse** async pool init (`server.py:59,156-162`) — verify whether there is an explicit pool initialization step that readiness can gate on, or whether the pool is created implicitly by the first request (in which case readiness can't meaningfully gate on it).
