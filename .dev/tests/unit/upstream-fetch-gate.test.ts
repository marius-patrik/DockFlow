import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fetchUpstream, fetchUpstreamStream } from '../../../packages/server/src/fetch-upstream';

/**
 * One-upstream-fetch gate (PLAN row 2, gates audit): AGENTS.md makes
 * `fetchUpstream` the one server-side upstream fetch — manual
 * redirects, per-hop SSRF guard, credential stripping, body cap
 * before buffering. A bare `fetch(` (or http/https request, or a
 * third-party HTTP client) anywhere else in the server silently
 * bypasses all of that, so this scanner holds the class at zero
 * outside the fetcher itself. Behavioural tests below prove the
 * fetcher's redirect contract through a real local server.
 */

const root = path.resolve(import.meta.dir, '../../..');

/** Strip comments so prose naming a call is not a call site. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

/**
 * Strip string/template literal contents: browser code embedded in a
 * served page template is client code, not a server call site.
 */
function stripLiterals(source: string): string {
  return source
    .replace(/`(?:\\[\s\S]|[^`\\])*`/g, '``')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""');
}

/**
 * Direct upstream-fetch call sites in one server source file, as
 * stable labels. `fetchUpstream(...)`, method calls (`x.fetch(`),
 * and identifiers merely containing the word (`prefetch(`) are the
 * sanctioned shapes and never count.
 */
export function directFetchSites(source: string): string[] {
  const sites: string[] = [];
  for (const match of source.matchAll(
    /(?:from\s+|require\(\s*|import\(\s*)['"](axios|got|undici|node-fetch)['"]/g,
  )) {
    sites.push(`import:${match[1]}`);
  }
  const code = stripLiterals(stripComments(source));
  for (const match of code.matchAll(/(?<![\w$.#])(?:globalThis\.|Bun\.)?fetch\s*\(/g)) {
    // A method definition (`async fetch(request, server) {}` in the
    // Bun.serve options) declares the handler; it calls nothing.
    const before = code.slice(Math.max(0, match.index - 16), match.index);
    if (/\basync\s+$/.test(before)) continue;
    sites.push(match[0].replace(/\s*\($/, ''));
  }
  for (const match of code.matchAll(/\b(https?)\.(get|request)\s*\(/g)) {
    sites.push(`${match[1]}.${match[2]}`);
  }
  return sites;
}

describe('one upstream fetch (server)', () => {
  test('scanner catches bare, globalThis, Bun and node http fetches', () => {
    expect(directFetchSites('const r = await fetch(url);')).toEqual(['fetch']);
    expect(directFetchSites('await globalThis.fetch(url);')).toEqual(['globalThis.fetch']);
    expect(directFetchSites('await Bun.fetch(url);')).toEqual(['Bun.fetch']);
    expect(directFetchSites('https.get(url, cb); http.request(opts);')).toEqual([
      'https.get',
      'http.request',
    ]);
    expect(directFetchSites("import axios from 'axios';")).toEqual(['import:axios']);
  });

  test('scanner allows the shared fetcher, methods and prose', () => {
    expect(
      directFetchSites(
        [
          "import { fetchUpstream } from '../fetch-upstream';",
          'const r = await fetchUpstream(url, { maxBytes: 1024 });',
          'await client.fetch(url);',
          'await this.#fetch(url);',
          'prefetch(url);',
          'const page = `<script>fetch(location.pathname)</script>`;',
          'const opts = { async fetch(request, server) { return route(request); } };',
          '// never call fetch( directly here',
          'const label = "https:";',
        ].join('\n'),
      ),
    ).toEqual([]);
  });

  test('no direct fetch in server source outside fetch-upstream.ts', () => {
    const files = globSync('packages/server/src/**/*.ts', { cwd: root });
    expect(files.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of files) {
      if (file === 'packages/server/src/fetch-upstream.ts') continue;
      const sites = directFetchSites(readFileSync(path.join(root, file), 'utf8'));
      if (sites.length) offenders.push(`${file}: ${sites.join(', ')}`);
    }
    expect(offenders).toEqual([]);
  });
});

describe('fetchUpstream redirect contract', () => {
  test('followRedirects:false returns the redirect; default follows it', async () => {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === '/latest') {
          return new Response('see elsewhere', {
            status: 302,
            headers: { location: '/releases/app_1.2.3.tgz' },
          });
        }
        return new Response('archive-bytes', { status: 200 });
      },
    });
    try {
      const base = `http://127.0.0.1:${server.port}`;
      const policy = { allowLoopback: true };
      const manual = await fetchUpstream(`${base}/latest`, {
        followRedirects: false,
        policy,
      });
      expect(manual.status).toBe(302);
      expect(manual.headers).toContainEqual(['location', '/releases/app_1.2.3.tgz']);
      expect(new TextDecoder().decode(manual.body)).toBe('see elsewhere');
      expect(manual.finalUrl).toBe(`${base}/latest`);

      const followed = await fetchUpstream(`${base}/latest`, { policy });
      expect(followed.status).toBe(200);
      expect(new TextDecoder().decode(followed.body)).toBe('archive-bytes');
      expect(followed.finalUrl).toBe(`${base}/releases/app_1.2.3.tgz`);
    } finally {
      server.stop(true);
    }
  });

  test('stream entry follows redirects and hands over the body', async () => {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === '/mount') {
          return new Response(null, { status: 302, headers: { location: '/live' } });
        }
        return new Response('audio-chunk', {
          status: 200,
          headers: { 'content-type': 'audio/mpeg', 'content-length': '11' },
        });
      },
    });
    try {
      const result = await fetchUpstreamStream(`http://127.0.0.1:${server.port}/mount`, {
        policy: { allowLoopback: true },
      });
      expect(result.status).toBe(200);
      expect(result.finalUrl).toBe(`http://127.0.0.1:${server.port}/live`);
      expect(result.headers).toContainEqual(['content-length', '11']);
      expect(await new Response(result.body).text()).toBe('audio-chunk');
    } finally {
      server.stop(true);
    }
  });

  test('body cap refuses an over-cap response', async () => {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch: () => new Response('x'.repeat(4096)),
    });
    try {
      await expect(
        fetchUpstream(`http://127.0.0.1:${server.port}/big`, {
          maxBytes: 1024,
          policy: { allowLoopback: true },
        }),
      ).rejects.toThrow();
    } finally {
      server.stop(true);
    }
  });
});
