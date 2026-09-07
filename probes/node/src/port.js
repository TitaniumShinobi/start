import net from 'node:net';

/**
 * Returns true if no process is currently listening on (port, host).
 * Uses a raw TCP connect attempt; connection-refused => available,
 * successful => in-use.
 *
 * @param {number} port
 * @param {string} [host='127.0.0.1']
 * @param {number} [timeoutMs=2000]
 * @returns {Promise<boolean>}
 */
export function isPortAvailable(port, host = '127.0.0.1', timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (available) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(available);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(false));
    socket.once('timeout', () => finish(true));
    socket.once('error', (err) => {
      if (err && err.code === 'ECONNREFUSED') finish(true);
      else finish(false);
    });
    socket.connect(port, host);
  });
}

/**
 * Polls until a port becomes available (no listener) or timeout.
 *
 * @param {number} port
 * @param {object} [opts]
 * @param {string} [opts.host='127.0.0.1']
 * @param {number} [opts.timeoutMs=10000]
 * @param {number} [opts.intervalMs=250]
 * @returns {Promise<boolean>} true if available before timeout.
 */
export async function waitForPort(port, { host = '127.0.0.1', timeoutMs = 10000, intervalMs = 250 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const available = await isPortAvailable(port, host);
    if (available) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}
