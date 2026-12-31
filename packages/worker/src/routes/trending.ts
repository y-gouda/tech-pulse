// packages/worker/src/routes/trending.ts
import { Hono } from 'hono';
import type { Env } from '../index';
import { getCachedResponse } from '../lib/cache';
import type { TrendingData } from '@tech-pulse/shared/types';

const trending = new Hono<{ Bindings: Env }>();

trending.get('/api/trending', async (c) => {
  const section = c.req.query('section');

  if (!section || (section !== 'tech' && section !== 'news')) {
    return c.json({ ok: false, error: 'Query parameter "section" must be "tech" or "news"' }, 400);
  }

  const data = await getCachedResponse<TrendingData>(c.env.CACHE, `trending:${section}`);
  return c.json({
    ok: true,
    data: data ?? ({ keywords: [], updatedAt: null } satisfies TrendingData),
  });
});

export default trending;
