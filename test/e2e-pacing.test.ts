import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMockFetch, enqueueError, enqueueSuccess } from './helpers/mock-fetch.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('OMOPHUB_API_KEY', 'oh_pacing_fixture');
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('fast calls stay under 40 per rolling minute even across isolated test files', async () => {
  const starts: number[] = [];
  vi.stubGlobal('fetch', async () => {
    starts.push(Date.now());
    return Response.json({ success: true, data: {} });
  });
  for (let file = 0; file < 3; file++) {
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
    expect(window.length).toBeLessThanOrEqual(40);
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
    expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(1500);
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
