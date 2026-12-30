import { afterEach, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { endpointMediaUrl } from '../../../packages/client/src/lib/remote-servers/endpoint-media-url';
import type { RemoteServerEntry } from '../../../packages/client/src/lib/remote-servers/remote-server-types';
import { setActiveRemoteServer } from '../../../packages/client/src/lib/remote-servers/set-active-remote-server';

const desktop: RemoteServerEntry = {
  id: 'desktop',
  name: 'Desktop',
  origin: 'https://desktop.example.ts.net:8443',
  authMethod: 'ssh-key',
  transport: 'tailscale',
  ssh: null,
  color: null,
  icon: null,
};

afterEach(() => setActiveRemoteServer(null));

describe('endpointMediaUrl', () => {
  test('same-origin keeps relative media paths', () => {
    expect(endpointMediaUrl('/api/music/artwork/7')).toBe('/api/music/artwork/7');
  });

  test('paired client re-points server media at the active server', () => {
    setActiveRemoteServer(desktop);
    expect(endpointMediaUrl('/api/music/artwork/7')).toBe(
      'https://desktop.example.ts.net:8443/api/music/artwork/7',
    );
    expect(endpointMediaUrl('/api/music/stream/7?quality=high')).toBe(
      'https://desktop.example.ts.net:8443/api/music/stream/7?quality=high',
    );
  });

  test('absolute/data/blob pass through; empty stays undefined', () => {
    setActiveRemoteServer(desktop);
    expect(endpointMediaUrl('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
    expect(endpointMediaUrl('data:image/png;base64,x')).toBe('data:image/png;base64,x');
    expect(endpointMediaUrl('blob:http://localhost/id')).toBe('blob:http://localhost/id');
    expect(endpointMediaUrl(null)).toBeUndefined();
    expect(endpointMediaUrl('')).toBeUndefined();
  });

  test('gate: no client fetch/artwork bypasses the active server', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (!path.endsWith('packages/server/src')) walk(path);
        } else if (/\.tsx?$/.test(name)) {
          const text = readFileSync(path, 'utf8');
          if (/fetch\(\s*['"`]\/api\//.test(text)) offenders.push(`${path}: fetch('/api`);
          if (/src=\{[A-Za-z0-9_.?]*([Aa]rtworkUrl|artistImageUrl)\}/.test(text)) {
            offenders.push(`${path}: unwrapped artwork src`);
          }
        }
      }
    };
    for (const dir of [
      'packages/client/src/components/music',
      'packages/client/src/panels',
      'packages/client/src/hooks',
    ])
      walk(dir);
    expect(offenders).toEqual([]);
  });
});
