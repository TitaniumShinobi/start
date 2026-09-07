import { compareAddresses, createCapabilityAddress } from '../mdbo/address.js';

export class CapabilityRegistry {
  #capabilities = new Map();

  register(definition) {
    const address = createCapabilityAddress(definition.address);
    if (this.#capabilities.has(address.value)) {
      throw new Error(`duplicate capability address: ${address.value}`);
    }
    if (typeof definition.isApplicable !== 'function' || typeof definition.execute !== 'function') {
      throw new TypeError('capability requires isApplicable and execute functions');
    }
    const capability = Object.freeze({
      ...definition,
      address,
      operators: Object.freeze([...(definition.operators || [])]),
    });
    this.#capabilities.set(address.value, capability);
    return capability;
  }

  list() {
    return [...this.#capabilities.values()].sort((a, b) => compareAddresses(a.address, b.address));
  }
}
