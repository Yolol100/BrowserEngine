// Adapted from Universal Agent Browser Bridge src/tab-lease.ts (MIT).
// Copyright (c) 2026 Utsav Upendra. See LICENSES/universal-bridge.txt.
// Unlike the upstream queue, this task controller rejects overlapping work.
export class TaskLease {
  #active = new Map();
  #generation = 0;
  async run(key, fn) {
    if (this.#active.has(key)) throw Error("LEASE_BUSY");
    const generation = ++this.#generation;
    this.#active.set(key, generation);
    const assertCurrent = () => {
      if (this.#active.get(key) !== generation) throw Error("STALE_LEASE");
    };
    try { return await fn(assertCurrent); }
    finally { if (this.#active.get(key) === generation) this.#active.delete(key); }
  }
}
