import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const startRoot = join(here, '..', '..', '..');

// Minimal JSON Schema draft-07 validator covering the constructs our schemas
// use (const, type, required, properties, patternProperties,
// additionalProperties, minimum/maximum, pattern, enum). Kept dependency-free.
// It is intentionally strict and tested against our own schema files.

function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function collectErrors(schema, value, path, errors) {
  if (schema === true) return;
  if (schema === false) { errors.push(`${path}: schema false`); return; }

  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${path}: const mismatch`);
  }
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.includes(typeOf(value))) {
      errors.push(`${path}: expected ${schema.type}, got ${typeOf(value)}`);
    }
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${path}: not in enum`);
  }
  if (schema.minimum !== undefined && typeof value === 'number' && value < schema.minimum) {
    errors.push(`${path}: below minimum ${schema.minimum}`);
  }
  if (schema.maximum !== undefined && typeof value === 'number' && value > schema.maximum) {
    errors.push(`${path}: above maximum ${schema.maximum}`);
  }
  if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value)) {
    errors.push(`${path}: pattern mismatch`);
  }

  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    if (schema.required) {
      if (Array.isArray(schema.required)) {
        for (const key of schema.required) {
          if (!(key in value)) errors.push(`${path}: missing required '${key}'`);
        }
      }
      // boolean `required` is an informational marker used in our contract
      // property subschemas; it is not a JSON Schema keyword and is ignored.
    }
    if (schema.properties) {
      for (const [key, sub] of Object.entries(schema.properties)) {
        if (key in value) collectErrors(sub, value[key], `${path}.${key}`, errors);
      }
    }
    if (schema.patternProperties) {
      for (const [pattern, sub] of Object.entries(schema.patternProperties)) {
        const re = new RegExp(pattern);
        for (const key of Object.keys(value)) {
          if (re.test(key)) collectErrors(sub, value[key], `${path}.${key}`, errors);
        }
      }
    }
    if (schema.additionalProperties !== undefined) {
      const known = new Set(Object.keys(schema.properties || {}));
      for (const key of Object.keys(value)) {
        let matched = known.has(key);
        if (!matched && schema.patternProperties) {
          for (const pattern of Object.keys(schema.patternProperties)) {
            if (new RegExp(pattern).test(key)) { matched = true; break; }
          }
        }
        if (schema.additionalProperties === false && !matched) {
          errors.push(`${path}: additional property '${key}' not allowed`);
        } else if (typeof schema.additionalProperties === 'object' && !matched) {
          collectErrors(schema.additionalProperties, value[key], `${path}.${key}`, errors);
        }
      }
    }
  } else if (Array.isArray(value) && schema.items) {
    value.forEach((item, i) => collectErrors(schema.items, item, `${path}[${i}]`, errors));
  }

  if (schema.anyOf) {
    let matched = false;
    for (const sub of schema.anyOf) {
      const subErrors = [];
      collectErrors(sub, value, path, subErrors);
      if (subErrors.length === 0) { matched = true; break; }
    }
    if (!matched) errors.push(`${path}: no anyOf branch matched`);
  }
}

function validate(schema, instance) {
  const errors = [];
  collectErrors(schema, instance, '$', errors);
  return errors;
}

function readContract(name) {
  return JSON.parse(readFileSync(join(startRoot, 'contracts', name), 'utf8'));
}

function readSchema(name) {
  return JSON.parse(readFileSync(join(startRoot, 'schemas', name), 'utf8'));
}

test('ports-v1 contract validates against ports schema', () => {
  const errors = validate(readSchema('ports-v1.schema.json'), readContract('ports-v1.json'));
  assert.deepEqual(errors, []);
});

test('readiness-v1 contract validates against readiness schema', () => {
  const errors = validate(readSchema('readiness-v1.schema.json'), readContract('readiness-v1.json'));
  assert.deepEqual(errors, []);
});

test('health-v1 contract validates against health schema', () => {
  const errors = validate(readSchema('health-v1.schema.json'), readContract('health-v1.json'));
  assert.deepEqual(errors, []);
});

test('ports-v1 has no port collisions', () => {
  const c = readContract('ports-v1.json');
  const seen = new Map();
  for (const [name, p] of Object.entries(c.ports)) {
    const port = p.port ?? p.port_dev;
    if (seen.has(port)) assert.fail(`port ${port} claimed by ${seen.get(port)} and ${name}`);
    seen.set(port, name);
  }
});

test('readiness-v1 enforces fail-closed and never-true-before-init', () => {
  const c = readContract('readiness-v1.json');
  assert.equal(c.semantics.never_true_before_init, true);
  assert.equal(c.semantics.must_fail_closed, true);
  assert.equal(c.semantics.must_not_predate_deferred_init, true);
  assert.equal(c.semantics.must_be_atomic, true);
  assert.equal(c.semantics.must_not_cache_beyond_lease_seconds, true);
});

test('ports-v1 all entries verified against source', () => {
  const c = readContract('ports-v1.json');
  for (const [name, p] of Object.entries(c.ports)) {
    assert.equal(p.verified, true, `${name} must be verified=true`);
  }
});

test('ports-v1 backend/frontend pairs do not collide with their own product', () => {
  const c = readContract('ports-v1.json');
  const productPorts = new Map();
  for (const [name, p] of Object.entries(c.ports)) {
    const product = name.split('-')[0];
    const port = p.port ?? p.port_dev;
    if (!productPorts.has(product)) productPorts.set(product, []);
    productPorts.get(product).push(port);
  }
  for (const [product, ports] of productPorts) {
    const unique = new Set(ports);
    assert.equal(unique.size, ports.length, `${product} has colliding internal ports`);
  }
});
