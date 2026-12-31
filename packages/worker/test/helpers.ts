import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import type { Env } from '../src/index';

const rootPath = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url).href);

// Splits schema.sql into statements, keeping trigger bodies (BEGIN ... END;) intact
function schemaStatements(): string[] {
  const sql = readFileSync(rootPath('db/schema.sql'), 'utf8').replace(/--.*$/gm, '');
  const statements: string[] = [];
  let current = '';
  for (const line of sql.split('\n')) {
    current += `${line}\n`;
    const complete = current.includes('CREATE TRIGGER') ? /^END;/.test(line) : /;\s*$/.test(line);
    if (complete) {
      statements.push(current.trim());
      current = '';
    }
  }
  return statements.filter((s) => !s.startsWith('PRAGMA'));
}

// Local in-memory D1 and KV with the real schema applied. Never touches production.
export async function createTestEnv(): Promise<{ env: Env; dispose: () => Promise<void> }> {
  const proxy = await getPlatformProxy<Record<string, unknown>>({
    configPath: rootPath('wrangler.toml'),
    persist: false,
    remoteBindings: false,
  });
  const env = { DB: proxy.env.DB, CACHE: proxy.env.CACHE } as Env;
  await env.DB.batch(schemaStatements().map((s) => env.DB.prepare(s)));
  return { env, dispose: proxy.dispose };
}
