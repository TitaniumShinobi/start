/**
 * Waits until every dependency gate reports ready, or timeout.
 *
 * @param {Array<{ name: string, check: () => (boolean|Promise<boolean>), required?: boolean }>} gates
 * @param {object} [opts]
 * @param {number} [opts.timeoutMs=15000]
 * @param {number} [opts.intervalMs=500]
 * @returns {Promise<{ ready: boolean, unready: Array<string>, failures: Array<string> }>}
 */
export async function waitForDependencies(gates, { timeoutMs = 15000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const unready = [];
    const failures = [];
    for (const gate of gates) {
      try {
        const ok = await gate.check();
        if (!ok) unready.push(gate.name);
      } catch (err) {
        failures.push(gate.name);
        unready.push(gate.name);
      }
    }
    if (unready.length === 0) {
      return { ready: true, unready: [], failures: [] };
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  // Final determination after timeout.
  const finalUnready = [];
  const finalFailures = [];
  for (const gate of gates) {
    try {
      const ok = await gate.check();
      if (!ok) finalUnready.push(gate.name);
    } catch (err) {
      finalFailures.push(gate.name);
      finalUnready.push(gate.name);
    }
  }
  return { ready: false, unready: finalUnready, failures: finalFailures };
}
