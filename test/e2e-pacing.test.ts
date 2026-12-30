import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMockFetch, enqueueError, enqueueSuccess } from './helpers/mock-fetch.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(Symbol.for('omophub-node:e2e:next-slot'), undefined);
  vi.stubEnv('OMOPHUB_API_KEY', 'oh_pacing_fixture');
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('sequential files respect the 24-request rolling window even with fresh globals', async () => {
  const starts: number[] = [];
  vi.stubGlobal('fetch', async () => {
    starts.push(Date.now());
    return Response.json({ success: true, data: {} });
  });
  for (let file = 0; file < 3; file++) {
    vi.stubGlobal(Symbol.for('omophub-node:e2e:next-slot'), undefined);
    vi.resetModules();
    const { e2eClient, e2eClientNoRetry } = await import('../e2e/_helpers.js');
    for (let i = 0; i < 16; i++) {
      const client = i % 2 ? e2eClient() : e2eClientNoRetry();
      const request = client.get('/vocabularies');
      await vi.runAllTimersAsync();
      expect((await request).error).toBeNull();
    }
  }
  expect(starts).toHaveLength(48);
  for (const start of starts) {
    const window = starts.filter((time) => time >= start && time < start + 60_000);
    expect(window.length).toBeLessThanOrEqual(24);
  }
});

test('each page and retry uses a slot, and exhausted retries still report a 429', async () => {
  const transport = createMockFetch();
  const starts: number[] = [];
  vi.stubGlobal('fetch', (...args: Parameters<typeof fetch>) => {
    starts.push(Date.now());
    return transport(...args);
  });
  enqueueSuccess(transport, { concepts: [{ concept_id: 1 }] });
  for (let i = 0; i < 3; i++) {
    enqueueError(transport, 429, undefined, { 'Retry-After': '1' });
  }
  const { e2eClient } = await import('../e2e/_helpers.js');
  const pages = e2eClient().search.basicAll('diabetes', { pageSize: 1, maxPages: 2 });
  await vi.runAllTimersAsync();
  const result = await pages;
  expect(result.errors[0]?.name).toBe('rate_limit_exceeded');
  expect(starts).toHaveLength(4);
  for (let i = 1; i < starts.length; i++) {
    expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(2750);
  }
});

test('aborting during a pacing delay never sends the request', async () => {
  const transport = createMockFetch();
  vi.stubGlobal('fetch', transport);
  const { e2eClient } = await import('../e2e/_helpers.js');
  const controller = new AbortController();
  const request = e2eClient().get('/vocabularies', { signal: controller.signal });
  controller.abort();
  await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  await vi.runAllTimersAsync();
  expect(transport).not.toHaveBeenCalled();
});

test('concurrent clients from separate imports reserve distinct slots', async () => {
  const starts: number[] = [];
  vi.stubGlobal('fetch', async () => {
    starts.push(Date.now());
    return Response.json({ success: true, data: {} });
  });
  const a = await import('../e2e/_helpers.js');
  vi.resetModules();
  const b = await import('../e2e/_helpers.js');
  const results = Promise.all([
    a.e2eClient().get('/vocabularies'),
    b.e2eClientNoRetry().get('/vocabularies'),
  ]);
  await vi.runAllTimersAsync();
  expect((await results).map((result) => result.error)).toEqual([null, null]);
  expect(starts).toHaveLength(2);
  expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(2750);
});

test('timing probes reserve only the first attempt in advance and pace a retry', async () => {
  const { fetchForTimingProbe } = await import('../e2e/_helpers.js');
  const transport = createMockFetch();
  vi.stubGlobal('fetch', transport);
  const pending = fetchForTimingProbe();
  await vi.advanceTimersByTimeAsync(2750);
  const fetch = await pending;
  enqueueError(transport, 429);
  enqueueSuccess(transport, {});
  await fetch('https://example.test/first');
  const retry = fetch('https://example.test/retry');
  await vi.advanceTimersByTimeAsync(2749);
  expect(transport).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect((await retry).ok).toBe(true);
  expect(transport).toHaveBeenCalledTimes(2);
});
