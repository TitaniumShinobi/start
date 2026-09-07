# start — LIFE Technology Startup/Runtime-Health Authority

`start/` is the LIFE-wide authority for **ecosystem startup contracts and shared runtime-health primitives**. It is an independent, tightly bounded repository analogous to `auth/`: it owns contracts and reusable probes, not product internals.

## Authority boundary (what `start/` OWNS)

- **Startup/runtime-health contracts** — machine-readable, versioned definitions of what a LIFE product must expose for liveness (`/health`) and operational readiness (`/ready`), plus the ecosystem port registry.
- **Shared probe implementations** — small Node and Python packages that implement the readiness/health contract against any framework-neutral HTTP handler, plus port and graceful-shutdown helpers.
- **Dependency-graph and port-registry definitions** — the single source of truth for cross-product startup ordering and port allocation.

## Non-boundary (what `start/` MUST NOT own)

- **Product business logic** — no Chatty/VVAULT/Code/Quantum/CleanHouse/Mirage/VXRunner feature code.
- **Authentication, authorization, or session management** — that is `auth/` and product responsibility.
- **Databases, migrations, or schema management** — that is product and VVAULT responsibility.
- **Build/compile steps** — products build themselves.
- **Product-specific supervision** — products choose their own process supervisors (bash, Python, launchd, systemd). `start/` defines the *contract* they must satisfy, not the implementation.
- **Frontend or UI** — `start/` has no UI.

## Hierarchy

Repository `AGENTS.md` files in consuming products (Chatty, VVAULT, Code, Quantum, CleanHouse, Mirage, VXRunner, auth) take precedence over this file for their own product-local startup decisions. `start/` defines the cross-product *contracts* they implement; it does not override any product's internal supervision choice.

For cross-product work in a shared workspace, follow that workspace’s applicable guidance as well.

## Versioning

Every contract lives under `contracts/` with a version suffix (e.g. `ports-v1.json`, `readiness-v1.json`). Contracts are additive: a new version adds a new file rather than mutating an old one. Products pin the exact contract version they implement.

## Roles and responsibilities

- **`contracts/`** — source-of-truth JSON for ports, readiness, health, shutdown, dependency graph, and env registry. Versioned.
- **`schemas/`** — JSON Schema definitions validating each contract file.
- **`probes/node/`** — `@life/start-probes`: framework-neutral Node helpers (`createHealthHandler`, `createReadinessHandler`, `createGracefulShutdown`, `waitForPort`, `isPortAvailable`, `waitForDependencies`). ESM, Node >= 20.
- **`probes/python/`** — `start_probes`: framework-neutral Python helpers (Flask/WSGI compatible) mirroring the Node API.

## How products adopt `start/`

Products adopt incrementally, contract-by-contract. There is **no** requirement to adopt everything at once. A product may:

1. Implement `/health` liveness matching `health-v1` shape.
2. Implement `/ready` operational readiness matching `readiness-v1` (fail-closed, never true before init completes).
3. Adopt the port registry by referencing `contracts/ports-v1.json` instead of hardcoding.
4. Adopt `createReadinessHandler`/`createHealthHandler` from the shared probes.
5. Optionally adopt `createGracefulShutdown`.

Each step is independently testable. See `MIGRATION.md` for the exact incremental path and per-product adoption order.

## Verification rules

- **Runtime truth outranks documentation.** A product's actual behavior is the truth; `start/` contracts describe what is *required*, not what is observed.
- **Evidence outranks confidence.** Nothing is marked implemented-and-verified without a passing test or observed runtime behavior.
- **`/health` (liveness) is distinct from `/ready` (operational readiness).** A process may answer `/health` 200 while `/ready` returns 503. `/ready` MUST fail closed and MUST NOT become 200 until all initialization has completed.
- **Anything not established is `NOT ESTABLISHED`.** `start/` does not claim readiness for any product; products claim it for themselves.

## Working rules

- READ-ONLY toward every other LIFE repository. `start/` must not modify sibling product source.
- No picking a port for a product that conflicts with its current source-of-truth default.
- No claiming a product implements a contract unless there is test evidence for it.
