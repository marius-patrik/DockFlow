import { describe, expect, test } from 'bun:test';
import { collaborationWsUrl } from '../../../packages/client/src/lib/document-collaboration-client/collaboration-ws-url';
import { parseCollabInstances } from '../../../packages/server/src/collab-routing/parse-collab-instances';
import { resolveCollabRoute } from '../../../packages/server/src/collab-routing/resolve-collab-route';
import { routeDocumentOwner } from '../../../packages/server/src/collab-routing/route-document-owner';

const instances = parseCollabInstances(
  'alpha=https://alpha.example.com, beta=https://beta.example.com;2, gamma=https://gamma.example.com',
);
const docIds = Array.from({ length: 600 }, (_, i) => `node-${i}`);

describe('multi-instance collaboration routing (database.md §22)', () => {
  test('every instance independently resolves the same sticky owner', () => {
    for (const docId of docIds.slice(0, 50)) {
      const owners = instances.map(
        (self) =>
          resolveCollabRoute(docId, {
            DOCKFLOW_COLLAB_INSTANCES:
              'alpha=https://alpha.example.com,beta=https://beta.example.com;2,gamma=https://gamma.example.com',
            DOCKFLOW_INSTANCE_ID: self.id,
          }).ownerId,
      );
      expect(new Set(owners).size).toBe(1);
      expect(owners[0]).toBe(routeDocumentOwner(docId, instances).id);
    }
  });

  test('weighted share follows configured weights', () => {
    const counts = new Map<string, number>();
    for (const docId of docIds) {
      const owner = routeDocumentOwner(docId, instances).id;
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
    // beta carries weight 2 of 4 total: roughly half, clearly the most.
    expect(counts.get('beta')).toBeGreaterThan(240);
    expect(counts.get('beta')).toBeLessThan(360);
    expect(counts.get('alpha')).toBeGreaterThan(80);
    expect(counts.get('gamma')).toBeGreaterThan(80);
  });

  test('removing an instance remaps only its own documents', () => {
    const survivors = instances.filter((instance) => instance.id !== 'beta');
    let kept = 0;
    let moved = 0;
    for (const docId of docIds) {
      const before = routeDocumentOwner(docId, instances).id;
      const after = routeDocumentOwner(docId, survivors).id;
      if (before === 'beta') {
        expect(after === 'alpha' || after === 'gamma').toBe(true);
        moved++;
      } else {
        expect(after).toBe(before);
        kept++;
      }
    }
    expect(kept + moved).toBe(docIds.length);
    expect(moved).toBeGreaterThan(0);
  });

  test('unconfigured single instance owns everything locally', () => {
    expect(resolveCollabRoute('node-1', {})).toEqual({
      ownerId: 'local',
      ownerUrl: '',
      isLocal: true,
      instanceCount: 1,
    });
  });

  test('route names the owner origin and locality exactly', () => {
    const owner = routeDocumentOwner('node-7', instances);
    const route = resolveCollabRoute('node-7', {
      DOCKFLOW_COLLAB_INSTANCES:
        'alpha=https://alpha.example.com,beta=https://beta.example.com;2,gamma=https://gamma.example.com',
      DOCKFLOW_INSTANCE_ID: 'alpha',
    });
    expect(route).toEqual({
      ownerId: owner.id,
      ownerUrl: owner.url,
      isLocal: owner.id === 'alpha',
      instanceCount: 3,
    });
  });

  test('malformed operator config refuses by name', () => {
    expect(() => parseCollabInstances('alpha=not-a-url')).toThrow('alpha=not-a-url');
    expect(() =>
      parseCollabInstances('alpha=https://a.example.com,alpha=https://b.example.com'),
    ).toThrow('lists instance "alpha" twice');
    expect(() => parseCollabInstances('alpha=https://a.example.com;0')).toThrow(
      'non-positive weight',
    );
    expect(() =>
      resolveCollabRoute('node-1', {
        DOCKFLOW_COLLAB_INSTANCES: 'alpha=https://a.example.com',
        DOCKFLOW_INSTANCE_ID: 'delta',
      }),
    ).toThrow('DOCKFLOW_INSTANCE_ID must name one of');
    expect(() => routeDocumentOwner('  ', instances)).toThrow('documentId required');
  });

  test('client websocket targets the owner origin, local stays local', () => {
    const local = 'ws://localhost:5173/api/document/collaboration/ws?documentId=node%201';
    expect(collaborationWsUrl('node 1', null, local)).toBe(local);
    expect(
      collaborationWsUrl('node 1', { isLocal: true, ownerUrl: 'https://a.example.com' }, local),
    ).toBe(local);
    expect(
      collaborationWsUrl(
        'node 1',
        { isLocal: false, ownerUrl: 'https://beta.example.com:8443' },
        local,
      ),
    ).toBe('wss://beta.example.com:8443/api/document/collaboration/ws?documentId=node%201');
    expect(
      collaborationWsUrl('node 1', { isLocal: false, ownerUrl: 'http://beta.example.com' }, local),
    ).toBe('ws://beta.example.com/api/document/collaboration/ws?documentId=node%201');
    expect(collaborationWsUrl('node 1', { isLocal: false, ownerUrl: 'not a url' }, local)).toBe(
      local,
    );
  });

  test('origins normalise and default weight is one', () => {
    expect(parseCollabInstances('alpha=https://a.example.com/')).toEqual([
      { id: 'alpha', url: 'https://a.example.com', weight: 1 },
    ]);
    expect(parseCollabInstances(undefined)).toEqual([]);
    expect(parseCollabInstances('  ')).toEqual([]);
  });
});
