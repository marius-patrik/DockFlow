import { describe, expect, test } from 'bun:test';
import {
  type ContactComponent,
  solveContactSets,
} from '../../../packages/client/src/lib/cad/contact-sets';

const box = (
  id: string,
  min: [number, number, number],
  extra: Partial<ContactComponent> = {},
): ContactComponent => ({
  id,
  bounds: { min, max: [min[0] + 10, min[1] + 10, min[2] + 10] },
  ...extra,
});

const pair = (extra: Partial<ContactComponent> = {}, other: Partial<ContactComponent> = {}) =>
  solveContactSets({
    components: [box('a', [0, 0, 0], extra), box('b', [8, 0, 0], other)],
    contactSets: [{ id: 'set-1', componentIds: ['a', 'b'] }],
  });

const byId = (result: ReturnType<typeof solveContactSets>, id: string) =>
  result.components.find((component) => component.id === id);

describe('contact-set push-apart solving', () => {
  test('equal masses split the penetration along the minimum axis', () => {
    const result = pair();
    expect(result.ok).toBe(true);
    expect(result.resolved).toBe(true);
    expect(byId(result, 'a')?.displacement).toEqual([-1, 0, 0]);
    expect(byId(result, 'b')?.displacement).toEqual([1, 0, 0]);
    expect(byId(result, 'b')?.bounds.min).toEqual([9, 0, 0]);
    expect(result.contacts).toEqual([
      {
        aId: 'a',
        bId: 'b',
        setIds: ['set-1'],
        axis: 'x',
        normal: [1, 0, 0],
        penetration: 2,
        residualPenetration: 0,
        resolved: true,
      },
    ]);
  });

  test('separates along z when that overlap is smallest', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0]), box('b', [2, 2, 9])],
      contactSets: [{ id: 's', componentIds: ['a', 'b'] }],
    });
    expect(result.contacts[0]?.axis).toBe('z');
    expect(byId(result, 'a')?.displacement).toEqual([0, 0, -0.5]);
    expect(byId(result, 'b')?.displacement).toEqual([0, 0, 0.5]);
  });

  test('grounded component never moves; the other takes the full push', () => {
    const result = pair({ grounded: true });
    expect(byId(result, 'a')?.displacement).toEqual([0, 0, 0]);
    expect(byId(result, 'b')?.displacement).toEqual([2, 0, 0]);
    expect(result.resolved).toBe(true);
  });

  test('push splits by inverse mass', () => {
    const result = pair({ mass: 3 }, { mass: 1 });
    expect(byId(result, 'a')?.displacement).toEqual([-0.5, 0, 0]);
    expect(byId(result, 'b')?.displacement).toEqual([1.5, 0, 0]);
  });

  test('components sharing no enabled set pass through each other', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0]), box('b', [8, 0, 0]), box('c', [100, 0, 0])],
      contactSets: [
        { id: 's1', componentIds: ['a', 'c'] },
        { id: 's2', componentIds: ['b', 'c'], enabled: false },
      ],
    });
    expect(result.resolved).toBe(true);
    expect(result.contacts).toEqual([]);
    expect(result.skippedSetIds).toEqual(['s2']);
    expect(byId(result, 'a')?.displacement).toEqual([0, 0, 0]);
    expect(byId(result, 'b')?.displacement).toEqual([0, 0, 0]);
  });

  test('a pair in two sets collides once and reports both sets', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0]), box('b', [8, 0, 0])],
      contactSets: [
        { id: 's2', componentIds: ['b', 'a'] },
        { id: 's1', componentIds: ['a', 'b'] },
      ],
    });
    expect(result.contacts).toHaveLength(1);
    expect(result.contacts[0]?.setIds).toEqual(['s1', 's2']);
    expect(byId(result, 'b')?.displacement).toEqual([1, 0, 0]);
  });

  test('dragging pushes a chain of components ahead of it', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0]), box('b', [12, 0, 0]), box('c', [24, 0, 0])],
      contactSets: [{ id: 's', componentIds: ['a', 'b', 'c'] }],
      drag: { componentId: 'a', delta: [5, 0, 0] },
    });
    expect(result.resolved).toBe(true);
    expect(byId(result, 'a')?.displacement).toEqual([5, 0, 0]);
    expect(byId(result, 'b')?.displacement[0]).toBeCloseTo(3, 2);
    expect(byId(result, 'c')?.displacement[0]).toBeCloseTo(1, 2);
    expect(result.blockedBy).toEqual([]);
  });

  test('dragging into a grounded component reports blocked, unresolved', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0]), box('wall', [12, 0, 0], { grounded: true })],
      contactSets: [{ id: 's', componentIds: ['a', 'wall'] }],
      drag: { componentId: 'a', delta: [5, 0, 0] },
    });
    expect(result.resolved).toBe(false);
    expect(result.blockedBy).toEqual(['wall']);
    expect(result.contacts[0]?.residualPenetration).toBe(3);
    expect(result.contacts[0]?.resolved).toBe(false);
    expect(byId(result, 'wall')?.displacement).toEqual([0, 0, 0]);
  });

  test('two grounded components stay put and report the residual', () => {
    const result = pair({ grounded: true }, { grounded: true });
    expect(result.resolved).toBe(false);
    expect(byId(result, 'a')?.displacement).toEqual([0, 0, 0]);
    expect(byId(result, 'b')?.displacement).toEqual([0, 0, 0]);
    expect(result.contacts[0]?.residualPenetration).toBe(2);
  });

  test('penetration within tolerance counts as touching', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0]), box('b', [9.9995, 0, 0])],
      contactSets: [{ id: 's', componentIds: ['a', 'b'] }],
    });
    expect(result.resolved).toBe(true);
    expect(result.contacts).toEqual([]);
    expect(byId(result, 'b')?.displacement).toEqual([0, 0, 0]);
  });

  test('inelastic impulse equalises approaching velocities', () => {
    const result = pair({ velocity: [10, 0, 0] });
    expect(byId(result, 'a')?.velocity).toEqual([5, 0, 0]);
    expect(byId(result, 'b')?.velocity).toEqual([5, 0, 0]);
  });

  test('elastic impulse transfers velocity between equal masses', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0], { velocity: [10, 0, 0] }), box('b', [8, 0, 0])],
      contactSets: [{ id: 's', componentIds: ['a', 'b'] }],
      restitution: 1,
    });
    expect(byId(result, 'a')?.velocity).toEqual([0, 0, 0]);
    expect(byId(result, 'b')?.velocity).toEqual([10, 0, 0]);
  });

  test('degenerate input is refused by name, usable input still solves', () => {
    const result = solveContactSets({
      components: [
        box('a', [0, 0, 0]),
        box('a', [50, 0, 0]),
        { id: 'inverted', bounds: { min: [10, 0, 0], max: [0, 10, 10] } },
        box('b', [8, 0, 0], { mass: 0 }),
        box('c', [8, 0, 0]),
      ],
      contactSets: [
        { id: 's', componentIds: ['a', 'c', 'ghost'] },
        { id: 'lonely', componentIds: ['a'] },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.resolved).toBe(true);
    expect(result.refused.map((entry) => entry.id)).toEqual(['a', 'inverted', 'b', 's', 'lonely']);
    expect(byId(result, 'c')?.displacement).toEqual([1, 0, 0]);
  });

  test('invalid solve parameters fail the whole input with a reason', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0])],
      contactSets: [],
      restitution: 2,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('restitution');
  });

  test('dragging an unknown component fails with a reason', () => {
    const result = solveContactSets({
      components: [box('a', [0, 0, 0])],
      contactSets: [],
      drag: { componentId: 'ghost', delta: [1, 0, 0] },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('ghost');
  });

  test('a crowded row converges within tolerance', () => {
    const components = Array.from({ length: 8 }, (_, i) => box(`c${i}`, [i * 7, 0, 0]));
    const result = solveContactSets({
      components,
      contactSets: [{ id: 'row', componentIds: components.map((c) => c.id) }],
    });
    expect(result.resolved).toBe(true);
    expect(result.contacts.every((contact) => contact.residualPenetration <= 0.001)).toBe(true);
    const mins = result.components.map((component) => component.bounds.min[0]);
    for (let i = 1; i < mins.length; i++) {
      expect((mins[i] as number) - (mins[i - 1] as number)).toBeGreaterThanOrEqual(10 - 0.001);
    }
  });
});
