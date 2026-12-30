import { sleep } from '../src/common/utils/sleep.js';
import { OMOPHub } from '../src/index.js';

/**
 * Well-known concept IDs used across the e2e smoke suite. Same set the
 * Python and R SDK test suites use for cross-SDK parity.
 */
export const E2E_CONCEPT_IDS = {
  diabetes: 201826,
  aspirin: 1112807,
  hypertension: 316866,
  covid: 37311061,
} as const;

const API_KEY = process.env.OMOPHUB_API_KEY;

/**
 * Skip-or-run guard. If `OMOPHUB_API_KEY` isn't present in the
 * environment (CI without the secret, contributor without `.env`), the
 * suite no-ops with a clear message instead of failing.
 */
export const e2eEnabled = typeof API_KEY === 'string' && API_KEY.length > 0;

/**
 * Throws if you try to construct a client without the key — `e2eEnabled`
 * gates this so it should never fire inside an e2e test.
 */
export function e2eClient(): OMOPHub {
  if (!e2eEnabled) {
    throw new Error('e2eClient() called without OMOPHUB_API_KEY — guard with e2eEnabled.');
  }
  return new OMOPHub(API_KEY, {
    fetch: pacedFetch,
    // Generous timeout: some live queries (semantic search, exactMatch)
    // can take 15–25 s before responding.
    timeoutMs: 45_000,
    maxRetries: 2,
  });
}

/**
 * Client variant for tests that EXPECT an error response (404, 400, etc.)
 * — disables retries so a known-bad call fails fast and stays inside the
 * 90 s test timeout. Used by `server-errors.test.ts` and similar.
 */
export function e2eClientNoRetry(): OMOPHub {
  if (!e2eEnabled) {
    throw new Error('e2eClientNoRetry() called without OMOPHUB_API_KEY.');
  }
  return new OMOPHub(API_KEY, {
    fetch: pacedFetch,
    timeoutMs: 20_000,
    maxRetries: 0,
  });
}

// Live routes have returned limits of 24 and 40 per minute. Allow at most
// 22 attempts per minute, including retries. Vitest runs files sequentially.
// A fresh worker waits before its first request, and independent imports
// in the same worker reserve slots on the same clock.
const REQUEST_GAP_MS = 2_750;
const NEXT_SLOT = Symbol.for('omophub-node:e2e:next-slot');
const clock = globalThis as typeof globalThis & { [NEXT_SLOT]?: number };

async function waitForRequestSlot(signal?: AbortSignal): Promise<void> {
  const now = Date.now();
  const slot = Math.max(now, clock[NEXT_SLOT] ?? now + REQUEST_GAP_MS);
  clock[NEXT_SLOT] = slot + REQUEST_GAP_MS;
  if (slot > now) await sleep(slot - now, signal);
}

export const pacedFetch: typeof fetch = async (input, init) => {
  await waitForRequestSlot(init?.signal ?? undefined);
  return globalThis.fetch(input, init);
};

// Reserve the first attempt before starting a short timeout or abort timer.
// Any subsequent attempt on this client still goes through the shared queue.
export async function fetchForTimingProbe(): Promise<typeof fetch> {
  await waitForRequestSlot();
  let first = true;
  return (input, init) => {
    if (!first) return pacedFetch(input, init);
    first = false;
    return globalThis.fetch(input, init);
  };
}
