import { desc } from 'drizzle-orm';
import { checkDatabase, getDb } from '../db';
import { notes } from '../db/schema';

const port = Number(process.env.API_PORT ?? 3001);

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { 'access-control-allow-origin': '*' },
  });
}

const server = Bun.serve({
  hostname: '127.0.0.1',
  port,
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type',
        },
      });
    }

    if (url.pathname === '/api/health') {
      return json({ ok: true, database: await checkDatabase() });
    }

    if (url.pathname === '/api/notes' && request.method === 'GET') {
      const db = getDb();
      if (!db) return json([]);
      try {
        return json(await db.select().from(notes).orderBy(desc(notes.createdAt)).limit(50));
      } catch {
        return json({ error: 'database unreachable or table missing — run bun run db:push' }, 503);
      }
    }

    if (url.pathname === '/api/notes' && request.method === 'POST') {
      const db = getDb();
      if (!db) return json({ error: 'DATABASE_URL is not configured' }, 503);
      const payload = (await request.json().catch(() => null)) as { body?: unknown } | null;
      const body = typeof payload?.body === 'string' ? payload.body.trim() : '';
      if (!body) return json({ error: 'body is required' }, 400);
      try {
        const [note] = await db.insert(notes).values({ body }).returning();
        return json(note, 201);
      } catch {
        return json({ error: 'database unreachable or table missing — run bun run db:push' }, 503);
      }
    }

    return json({ error: 'not found' }, 404);
  },
});

console.log(`Dockflow API listening on http://127.0.0.1:${server.port}`);
