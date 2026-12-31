import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { handleFetchFeeds } from '../src/cron/fetch-feeds';
import type { Env } from '../src/index';
import { createTestEnv } from './helpers';

const rss = (ids: (string | number)[]) =>
  `<rss><channel>${ids
    .map((id) => `<item><title>t${id}</title><link>https://example.com/${id}</link></item>`)
    .join('')}</channel></rss>`;

let env: Env;
let dispose: () => Promise<void>;
let feedXml: string;

beforeAll(async () => {
  ({ env, dispose } = await createTestEnv());
}, 30_000);
afterAll(() => dispose());

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM articles'),
    env.DB.prepare('DELETE FROM feeds'),
    env.DB.prepare("INSERT INTO feeds (name, url, category) VALUES ('Test', 'https://example.com/feed', 'programming')"),
  ]);
  vi.stubGlobal('fetch', async () => new Response(feedXml));
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function storedUrls(): Promise<string[]> {
  const { results } = await env.DB.prepare('SELECT url FROM articles ORDER BY id').all<{ url: string }>();
  return results.map((r) => r.url);
}

it('stores each URL once when a feed repeats it', async () => {
  feedXml = rss(['a', 'a', 'b']);
  await handleFetchFeeds(env);
  expect(await storedUrls()).toEqual(['https://example.com/a', 'https://example.com/b']);
});

// 250 items also crosses D1's limit of 100 bound parameters per query
it('inserts only articles that are not stored yet', async () => {
  const ids = Array.from({ length: 250 }, (_, i) => i);
  feedXml = rss(ids);
  await handleFetchFeeds(env);
  expect(await storedUrls()).toHaveLength(250);

  let inserts = 0;
  const DB = {
    prepare: (sql: string) => {
      if (sql.startsWith('INSERT')) inserts++;
      return env.DB.prepare(sql);
    },
    batch: (statements: D1PreparedStatement[]) => env.DB.batch(statements),
  } as unknown as D1Database;

  await handleFetchFeeds({ ...env, DB });
  expect(inserts).toBe(0);

  feedXml = rss([...ids, 'new']);
  await handleFetchFeeds({ ...env, DB });
  expect(inserts).toBe(1);
  expect(await storedUrls()).toHaveLength(251);
});
