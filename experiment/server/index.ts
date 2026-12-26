import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createApp } from './app.ts';
import { Db } from './db.ts';

const root = join(import.meta.dirname, '..');
const data = process.env.DATA_DIR ?? join(root, 'data');
const port = Number(process.env.PORT ?? 8787);
const hostname = process.env.HOST ?? '127.0.0.1';

const db = new Db(join(data, 'app.db'), join(data, 'lexicon.db'));
const app = createApp(db, {
  secureCookies: process.env.SECURE_COOKIES === '1',
  clientIp: (c) => getConnInfo(c).remote.address ?? '',
});

const dist = join(root, 'dist');
if (existsSync(dist)) {
  const dir = relative(process.cwd(), dist) || '.';
  app.use('*', serveStatic({ root: dir }));
  app.get('*', serveStatic({ root: dir, path: 'index.html' })); // client-side routes
}

serve({ fetch: app.fetch, port, hostname }, () => console.log(`Vocabulary builder on http://localhost:${port}`));
