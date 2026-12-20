![Start, a LIFE Technology AI Wizard](assets/start-banner.png)

# Start

**Know what’s ready, not just what’s running.**

Start is LIFE Technology’s free startup and runtime-health Wizard. It helps developers find the right startup and test commands and distinguish a process that’s listening from a service that’s ready to use.

## Use Start

This private repository contains the source baseline, not a Marketplace release. With Node.js installed, run its CLI from this checkout against a repository you trust:

```sh
node bin/start --json
```

The CLI can execute discovered test targets. Use it only on repositories whose scripts you trust.

## Technical reference

- Shared JSON contracts and schemas define startup, ports, liveness, readiness, and shutdown.
- Node.js and Python probes keep liveness separate from readiness. A listening service can still be initializing.
- The product owns its authentication, migrations, business logic, and startup commands.

See the [adoption guide](MIGRATION.md), [readiness contract](contracts/readiness-v1.json), and [Node probe package](probes/node/package.json).

**Verify this checkout:** `npm test`.

[LIFE Technology](https://life.thewreck.org/)
