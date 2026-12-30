import type { CadCamMove, CadCamOperation } from '../cad-types';
import type { AdvancedCamContext, AdvancedCamOutput } from './cam-surface';
import { clamp } from './cam-turning-clamp';
import { turningProfile } from './turning-profile';

function profileRadiusAt(profile: Array<[number, number]>, z: number): number {
  if (z <= (profile[0]?.[0] ?? 0)) return profile[0]?.[1] ?? 0;
  for (let i = 1; i < profile.length; i++) {
    if (z <= (profile[i]?.[0] ?? 0)) {
      const [z0, r0] = profile[i - 1]!;
      const [z1, r1] = profile[i]!;
      return r0 + ((r1 - r0) * (z - z0)) / Math.max(z1 - z0, 1e-9);
    }
  }
  return profile[profile.length - 1]?.[1] ?? 0;
}

export function generateTurningOperation(
  op: CadCamOperation,
  ctx: AdvancedCamContext,
): AdvancedCamOutput {
  const warnings: string[] = [];
  const metrics: Record<string, number> = {};
  const moves: CadCamMove[] = [];
  const lathe = ctx.setup.lathe;
  const profile = turningProfile(op);
  const profileMaxR = Math.max(...profile.map((p) => p[1]));
  const stockR = (lathe?.stockDiameterMm ?? (profileMaxR + 2) * 2) / 2;
  const stockLength = lathe?.stockLengthMm ?? Math.max(...profile.map((p) => p[0])) + 5;
  const zMin = Math.min(...profile.map((p) => p[0]));
  const zMax = Math.max(...profile.map((p) => p[0]));
  const safeX = (stockR + 5) * 2;
  let turning: AdvancedCamOutput['turning'];

  if (lathe && stockR * 2 > lathe.chuckDiameterMm)
    warnings.push(
      `stock diameter ${stockR * 2}mm exceeds chuck diameter ${lathe.chuckDiameterMm}mm`,
    );
  if (zMax > stockLength) warnings.push('profile extends beyond the bar stock length');

  const rapid = (x: number, z: number, extra?: Partial<CadCamMove>) =>
    moves.push({ type: 'rapid', x, y: 0, z, ...extra });
  const feed = (x: number, z: number, extra?: Partial<CadCamMove>) =>
    moves.push({ type: 'feed', x, y: 0, z, feedMmMin: ctx.feed, ...extra });
  const plunge = (x: number, z: number, extra?: Partial<CadCamMove>) =>
    moves.push({ type: 'plunge', x, y: 0, z, feedMmMin: ctx.plungeFeed, ...extra });

  switch (op.kind) {
    case 'turn-rough': {
      const grooves = op.grooves ?? [];
      for (const groove of grooves)
        if (groove.widthMm < ctx.tool.diameterMm)
          warnings.push(
            `groove at Z${groove.zMm} is ${groove.widthMm}mm wide, narrower than the ${ctx.tool.diameterMm}mm tool — roughing keeps clear, use a grooving tool`,
          );
      let passes = 0;
      let grooveSkips = 0;
      for (
        let r = stockR - ctx.stepdown;
        r >= Math.min(...profile.map((p) => p[1])) + ctx.leave - 1e-9;
        r -= ctx.stepdown
      ) {
        passes++;
        // Axial segments where this pass actually removes material and
        // stays out of narrow groove zones (grooving-aware).
        let segmentStart: number | null = null;
        const step = 0.5;
        for (let z = zMin - 2; z <= zMax + step; z += step) {
          const inGroove = grooves.some(
            (g) => Math.abs(z - g.zMm) <= g.widthMm / 2 && r > stockR - g.depthMm,
          );
          const cutting = z <= zMax && profileRadiusAt(profile, z) + ctx.leave < r && !inGroove;
          if (inGroove && profileRadiusAt(profile, z) + ctx.leave < r) grooveSkips++;
          if (cutting && segmentStart === null) segmentStart = z;
          if (!cutting && segmentStart !== null) {
            rapid(safeX, segmentStart);
            rapid(r * 2, segmentStart);
            feed(r * 2, z - step);
            rapid(safeX, z - step);
            segmentStart = null;
          }
        }
        if (passes > 500) break;
      }
      metrics.passes = passes;
      metrics.grooveSkippedSamples = grooveSkips;
      break;
    }
    case 'turn-finish': {
      const nose = ctx.tool.cornerRadiusMm ?? 0.4;
      rapid(safeX, zMin - 2);
      rapid(((profile[0]?.[1] ?? 0) + ctx.leave + nose * 0.2) * 2, zMin - 2);
      for (const [z, r] of profile) feed((r + ctx.leave + nose * 0.2) * 2, z);
      rapid(safeX, zMax + 2);
      metrics.profilePoints = profile.length;
      break;
    }
    case 'groove-part': {
      const grooveZ = op.grooveZMm ?? zMax;
      const width = clamp(op.grooveWidthMm ?? ctx.tool.diameterMm, 0.5, 50);
      const targetR = op.parting ? 0 : Math.max(profileRadiusAt(profile, grooveZ) - ctx.depth, 0);
      const pecks = Math.max(1, Math.ceil((stockR - targetR) / Math.max(ctx.stepdown, 0.5)));
      for (let i = 1; i <= pecks; i++) {
        const r = stockR - ((stockR - targetR) * i) / pecks;
        rapid(safeX, grooveZ);
        rapid((stockR + 1) * 2, grooveZ);
        plunge(r * 2, grooveZ);
        if (width > ctx.tool.diameterMm) {
          feed(r * 2, grooveZ + (width - ctx.tool.diameterMm) / 2);
          feed(r * 2, grooveZ - (width - ctx.tool.diameterMm) / 2);
          feed(r * 2, grooveZ);
        }
        rapid(safeX, grooveZ);
      }
      metrics.pecks = pecks;
      turning = { cycle: op.parting ? 'part' : 'groove' };
      break;
    }
    case 'thread-turn': {
      const pitch = clamp(op.pitchMm ?? ctx.tool.threadPitchMm ?? 1.5, 0.2, 12);
      const starts = Math.round(clamp(op.threadStarts ?? 1, 1, 8));
      const infeed = op.infeed ?? 'modified-flank';
      const majorR =
        op.threadSide === 'internal' ? profileMaxR : Math.max(profileMaxR, stockR - ctx.leave);
      const threadDepth = 0.613 * pitch;
      const passes = Math.max(2, Math.ceil(threadDepth / Math.max(ctx.stepdown, 0.05)));
      const lead = pitch * starts;
      const length = Math.max(zMax - zMin, pitch * 4);
      for (let start = 0; start < starts; start++)
        for (let pass = 1; pass <= passes; pass++) {
          const depthNow = threadDepth * Math.sqrt(pass / passes); // constant-area infeed
          const r = op.threadSide === 'internal' ? majorR + depthNow : majorR - depthNow;
          const flankShift =
            infeed === 'radial'
              ? 0
              : depthNow * Math.tan(Math.PI / 6) * (infeed === 'flank' ? 1 : 0.5);
          const zStart = zMin - lead + start * pitch + flankShift;
          rapid(safeX, zStart);
          rapid(r * 2, zStart);
          const steps = Math.max(36, Math.ceil((length / lead) * 36));
          for (let i = 1; i <= steps; i++) {
            const turns = (i / steps) * (length / lead);
            feed(r * 2, zStart + turns * lead, { cDeg: (turns * 360) % 360 });
          }
          rapid(safeX, zStart + length);
        }
      // Spring pass at full depth.
      rapid(safeX, zMin - lead);
      rapid(
        (op.threadSide === 'internal' ? majorR + threadDepth : majorR - threadDepth) * 2,
        zMin - lead,
      );
      feed((op.threadSide === 'internal' ? majorR + threadDepth : majorR - threadDepth) * 2, zMax);
      rapid(safeX, zMax);
      metrics.passes = passes * starts + 1;
      metrics.leadMm = lead;
      turning = { cycle: 'thread', pitchMm: pitch, starts, infeed };
      break;
    }
    case 'turn-drill': {
      const bore = ctx.tool.kind === 'boring-bar';
      const x = bore ? ctx.tool.diameterMm : 0;
      const depth = clamp(ctx.depth, 0.5, stockLength);
      const pecks = Math.max(1, Math.ceil(depth / Math.max(op.peckMm ?? ctx.tool.diameterMm, 0.5)));
      rapid(safeX, zMax + 5);
      rapid(x, zMax + 2);
      for (let i = 1; i <= pecks; i++) {
        plunge(x, zMax - (depth * i) / pecks);
        rapid(x, zMax + 2);
      }
      metrics.pecks = pecks;
      if (!bore && ctx.tool.kind !== 'drill')
        warnings.push('centreline drilling expects a drill or boring bar');
      break;
    }
    case 'live-tool': {
      const mode = op.liveToolMode ?? 'face-contour';
      if (ctx.setup.machineId !== 'mazak-millturn' && !lathe?.subSpindle)
        warnings.push('live tooling needs a mill-turn machine with a driven-tool turret');
      if (mode === 'cross-drill') {
        const points =
          op.geometry.kind === 'points' ? op.geometry.points : [[0, stockR] as [number, number]];
        for (const [z, angleDeg] of points) {
          rapid(safeX, z, { cDeg: angleDeg });
          plunge((stockR - ctx.depth) * 2, z, { cDeg: angleDeg });
          rapid(safeX, z, { cDeg: angleDeg });
        }
        metrics.holes = points.length;
      } else {
        // Face contour in polar (C, X) coordinates at the part face.
        const polygon =
          op.geometry.kind === 'polygon' || op.geometry.kind === 'polyline'
            ? op.geometry.points
            : ([
                [-10, -10],
                [10, -10],
                [10, 10],
                [-10, 10],
              ] as Array<[number, number]>);
        const faceZ = zMax;
        polygon.forEach(([px, py], i) => {
          const r = Math.hypot(px, py);
          const cDeg = ((Math.atan2(py, px) * 180) / Math.PI + 360) % 360;
          if (i === 0) {
            rapid(r * 2, faceZ + 5, { cDeg });
            plunge(r * 2, faceZ - ctx.depth, { cDeg });
          } else feed(r * 2, faceZ - ctx.depth, { cDeg });
        });
        const [fx, fy] = polygon[0] ?? [0, 0];
        feed(Math.hypot(fx, fy) * 2, faceZ - ctx.depth, {
          cDeg: ((Math.atan2(fy, fx) * 180) / Math.PI + 360) % 360,
        });
        rapid(safeX, faceZ + 5);
        metrics.contourPoints = polygon.length;
      }
      turning = { cycle: 'live-tool' };
      break;
    }
    case 'subspindle-transfer': {
      if (!lathe?.subSpindle)
        warnings.push('sub-spindle transfer needs a lathe setup with subSpindle enabled');
      const partZ = op.grooveZMm ?? zMax;
      const events = [
        'sub-spindle approach',
        'sub-chuck grip (M110)',
        'main chuck release',
        'cutoff at parting plane',
        'sub-spindle retract',
        'part eject (M111)',
      ];
      rapid(safeX, partZ + 30);
      feed(safeX, partZ + 5);
      feed((stockR + 1) * 2, partZ);
      plunge(0, partZ);
      rapid(safeX, partZ);
      feed(safeX, partZ + 60);
      metrics.events = events.length;
      turning = { cycle: 'transfer', events };
      break;
    }
    default:
      warnings.push(`turning operation ${op.kind} is not implemented`);
  }

  if (moves.length === 0) warnings.push('turning operation produced no moves');
  metrics.moves = moves.length;
  return { moves, warnings, metrics, turning };
}
