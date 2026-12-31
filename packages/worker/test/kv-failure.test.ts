import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import type { Env } from '../src/index';
import { createTestEnv } from './helpers';

const PATHS = [
  '/api/health',
  '/api/feeds',
  '/api/articles',
  '/api/articles/search?q=AI',
  '/api/trending?section=tech',
];

const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;

function get(env: Env, path: string) {
  const request = new Request(`http://localhost${path}`, {
    headers: { 'CF-Connecting-IP': '192.0.2.1' },
  });
  return worker.fetch(request, env, ctx);
}

const quotaExceeded = async () => {
  throw new Error('KV limit exceeded for the day.');
};

let env: Env;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ env, dispose } = await createTestEnv());
}, 30_000);
afterAll(() => dispose());
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('API when KV is unavailable', () => {
  it.each(PATHS)('serves %s when KV writes fail', async (path) => {
    const CACHE = { get: async () => null, put: quotaExceeded } as unknown as KVNamespace;
    const res = await get({ ...env, CACHE }, path);
    expect(res.status).toBe(200);
  });

  it.each(PATHS)('serves %s when KV reads fail', async (path) => {
    const CACHE = { get: quotaExceeded, put: quotaExceeded } as unknown as KVNamespace;
    const res = await get({ ...env, CACHE }, path);
    expect(res.status).toBe(200);
  });

  it('logs the failure', async () => {
    const CACHE = { get: async () => null, put: quotaExceeded } as unknown as KVNamespace;
    await get({ ...env, CACHE }, '/api/health');
    expect(console.error).toHaveBeenCalledWith('Rate limit check skipped (KV error):', expect.any(Error));
  });
});

describe('rate limiting', () => {
  it('still returns 429 once the limit is reached', async () => {
    const minute = Math.floor(Date.now() / 60_000);
    // Freeze the clock so the test cannot fail at a minute boundary
    vi.spyOn(Date, 'now').mockReturnValue(minute * 60_000);
    await env.CACHE.put('ratelimit:192.0.2.1', JSON.stringify({ minute, count: 60 }));
    const res = await get(env, '/api/health');
    vi.mocked(Date.now).mockRestore();
    expect(res.status).toBe(429);
  });
});
