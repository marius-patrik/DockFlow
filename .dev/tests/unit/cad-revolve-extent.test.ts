import { describe, expect, test } from 'bun:test';
import {
  type RevolveTargetSector,
  resolveRevolveExtent,
} from '../../../packages/client/src/lib/cad/resolve-revolve-extent';

// Rectangular profile: radius 5..10, axial 0..20.
const profile = [
  { radius: 5, axial: 0 },
  { radius: 10, axial: 0 },
  { radius: 10, axial: 20 },
  { radius: 5, axial: 20 },
];

const sector = (overrides: Partial<RevolveTargetSector> = {}): RevolveTargetSector => ({
  id: 'target',
  startAngleDeg: 90,
  endAngleDeg: 180,
  minRadius: 0,
  maxRadius: 50,
  minAxial: -50,
  maxAxial: 50,
  ...overrides,
});

describe('cad revolve extent resolution (PLAN 35-36)', () => {
  test('angle extent: one-side, flip, symmetric and two-sides', () => {
    expect(resolveRevolveExtent({ profile, mode: 'angle', angleDeg: 120 })).toMatchObject({
      status: 'resolved',
      sweepFromDeg: 0,
      sweepToDeg: 120,
      extentDeg: 120,
    });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'angle',
        angleDeg: 120,
        flip: true,
      }),
    ).toMatchObject({ sweepFromDeg: -120, sweepToDeg: 0, extentDeg: 120 });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'angle',
        angleDeg: 90,
        direction: 'symmetric',
      }),
    ).toMatchObject({ sweepFromDeg: -45, sweepToDeg: 45, extentDeg: 90 });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'angle',
        angleDeg: 90,
        angle2Deg: 30,
        direction: 'two-sides',
      }),
    ).toMatchObject({ sweepFromDeg: -30, sweepToDeg: 90, extentDeg: 120 });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'angle',
        angleDeg: 90,
        angle2Deg: 30,
        direction: 'two-sides',
        flip: true,
      }),
    ).toMatchObject({ sweepFromDeg: -90, sweepToDeg: 30 });
  });

  test('full extent sweeps the whole turn', () => {
    expect(resolveRevolveExtent({ profile, mode: 'full' })).toMatchObject({
      status: 'resolved',
      sweepFromDeg: 0,
      sweepToDeg: 360,
      extentDeg: 360,
    });
  });

  test('to-object stops at first contact, earliest target wins', () => {
    const result = resolveRevolveExtent({
      profile,
      mode: 'to-object',
      targets: [
        sector({ id: 'far', startAngleDeg: 200, endAngleDeg: 260 }),
        sector({ id: 'near', startAngleDeg: 75, endAngleDeg: 140 }),
      ],
    });
    expect(result).toMatchObject({
      status: 'resolved',
      sweepFromDeg: 0,
      sweepToDeg: 75,
      extentDeg: 75,
      contactTargetId: 'near',
      contactAngleDeg: 75,
    });
  });

  test('to-object wraps past 360 and flip searches the other way', () => {
    // Sector 350..20 does not contain angle 0's interior entry going
    // forward from 0 until 350; going backward it is entered at -10
    // (its 350 edge mirrored), but 0 is inside 350..20, so both report
    // already-intersecting.
    const wrapping = sector({ startAngleDeg: 350, endAngleDeg: 20 });
    expect(resolveRevolveExtent({ profile, mode: 'to-object', targets: [wrapping] }).status).toBe(
      'already-intersecting',
    );
    // Sector behind the profile: forward entry wraps almost full turn,
    // flipped entry is its near edge.
    const behind = sector({ startAngleDeg: 270, endAngleDeg: 330 });
    expect(resolveRevolveExtent({ profile, mode: 'to-object', targets: [behind] })).toMatchObject({
      extentDeg: 270,
      contactAngleDeg: 270,
    });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        flip: true,
        targets: [behind],
      }),
    ).toMatchObject({
      sweepFromDeg: -30,
      sweepToDeg: 0,
      extentDeg: 30,
      contactAngleDeg: -30,
    });
  });

  test('to-object plane target (equal start/end) is a to-face extent', () => {
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        targets: [sector({ startAngleDeg: 135, endAngleDeg: 135 })],
      }),
    ).toMatchObject({ status: 'resolved', extentDeg: 135 });
  });

  test('targets that miss the profile radially or axially never contact', () => {
    const result = resolveRevolveExtent({
      profile,
      mode: 'to-object',
      targets: [
        sector({ id: 'outside', minRadius: 11, maxRadius: 20 }),
        sector({ id: 'above', minAxial: 21, maxAxial: 30 }),
        sector({ id: 'bore', minRadius: 0, maxRadius: 4 }),
      ],
    });
    expect(result.status).toBe('no-contact');
    expect(result.extentDeg).toBe(0);
    expect(result.contactTargetId).toBeNull();
  });

  test('target in a profile notch is no contact despite bounds overlap', () => {
    // L-shaped profile; the notch is radius 5..10, axial 10..20.
    const notched = [
      { radius: 0, axial: 0 },
      { radius: 10, axial: 0 },
      { radius: 10, axial: 10 },
      { radius: 5, axial: 10 },
      { radius: 5, axial: 20 },
      { radius: 0, axial: 20 },
    ];
    const inNotch = sector({
      minRadius: 6,
      maxRadius: 9,
      minAxial: 12,
      maxAxial: 18,
    });
    expect(
      resolveRevolveExtent({
        profile: notched,
        mode: 'to-object',
        targets: [inNotch],
      }).status,
    ).toBe('no-contact');
    // The same sector lowered into the solid leg does contact.
    expect(
      resolveRevolveExtent({
        profile: notched,
        mode: 'to-object',
        targets: [{ ...inNotch, minAxial: 2, maxAxial: 8 }],
      }),
    ).toMatchObject({ status: 'resolved', extentDeg: 90 });
  });

  test('offset goes past contact or stops short, clamped to the turn', () => {
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        offsetDeg: 15,
        targets: [sector()],
      }),
    ).toMatchObject({ extentDeg: 105, contactAngleDeg: 90 });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        offsetDeg: -30,
        targets: [sector()],
      }),
    ).toMatchObject({ extentDeg: 60, contactAngleDeg: 90 });
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        offsetDeg: 400,
        targets: [sector()],
      }).extentDeg,
    ).toBe(360);
  });

  test('maxAngleDeg caps the to-object search', () => {
    expect(
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        maxAngleDeg: 45,
        targets: [sector()],
      }).status,
    ).toBe('no-contact');
  });

  test('invalid inputs fail closed with a reason', () => {
    const cases = [
      resolveRevolveExtent({ profile, mode: 'angle', angleDeg: 0 }),
      resolveRevolveExtent({ profile, mode: 'angle', angleDeg: 361 }),
      resolveRevolveExtent({
        profile,
        mode: 'angle',
        angleDeg: 300,
        angle2Deg: 90,
        direction: 'two-sides',
      }),
      resolveRevolveExtent({
        profile: profile.slice(0, 2),
        mode: 'full',
      }),
      resolveRevolveExtent({
        profile: [{ radius: -1, axial: 0 }, ...profile.slice(1)],
        mode: 'full',
      }),
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        direction: 'symmetric',
        targets: [sector()],
      }),
      resolveRevolveExtent({
        profile,
        mode: 'to-object',
        targets: [sector({ minRadius: 20, maxRadius: 10 })],
      }),
    ];
    for (const result of cases) {
      expect(result.status).toBe('invalid');
      expect(result.extentDeg).toBe(0);
      expect(result.reason).toBeTruthy();
    }
    expect(resolveRevolveExtent({ profile, mode: 'to-object', targets: [] }).status).toBe(
      'no-contact',
    );
  });

  test('invariant: every resolved sweep is ordered and within one turn', () => {
    // Seeded sweep over sector placements and directions (replayable).
    let seed = 39;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 200; i++) {
      const start = next() * 720 - 360;
      const result = resolveRevolveExtent({
        profile,
        mode: 'to-object',
        flip: next() > 0.5,
        offsetDeg: next() * 60 - 30,
        targets: [sector({ startAngleDeg: start, endAngleDeg: start + next() * 180 })],
      });
      expect(result.sweepFromDeg).toBeLessThanOrEqual(result.sweepToDeg);
      expect(result.extentDeg).toBeGreaterThanOrEqual(0);
      expect(result.extentDeg).toBeLessThanOrEqual(360);
      expect(result.extentDeg).toBeCloseTo(result.sweepToDeg - result.sweepFromDeg, 6);
    }
  });
});
