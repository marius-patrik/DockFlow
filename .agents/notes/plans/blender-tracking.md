# Blender Motion Tracking & Masking — slice 35 (§17)

Compound boxes in `.agents/notes/parity/blender.md` §17 stay unchecked until
every clause is verified end-to-end (standing convention); §17 lines
are annotated with what this slice lands. No new dependencies.

## Model (`document.tracking`, optional, old scenes valid)

- Clip: source, frame range/start/offset, proxy + timecode settings,
  display aspect, scopes/metadata toggles, annotations.
- Tracks: markers per frame (normalised x/y, keyframed flag, error),
  pattern/search size, motion model (translation, translation+rotation,
  translation+scale, affine, perspective), matching (SAD/NCC),
  channels (rgb/grayscale), normalize, mask flag, weight, parent object.
- Camera solve: focal length, principal point, Brown distortion
  (k1/k2/k3/p1/p2), keyframes A/B, tripod mode, refine options,
  solve error; scene setup (origin/floor/axis/scale/distance).
- Stabilization: translation/rotation/scale track refs, anchor frame,
  autoscale, influence.
- Masks: spline layers (points with feather offsets, parent track,
  blend mode, opacity, keyframed points), invert.

## Engine (`src/lib/blender/tracking.ts`, pure, shared)

- `normalizeTracking(document)` junk-tolerant, identity-stable.
- Pattern matching on grayscale patches: SAD + normalised
  cross-correlation scores, search-window best match (track step).
- Motion fit between marker sets: translation / similarity
  (rotation+scale) / affine / perspective homography least squares,
  residual error per model.
- Brown distortion distort/undistort (iterative inverse), focal/
  principal-point projection, reprojection error, solve readout
  (mean/max error, track coverage, keyframe span, warnings).
- Track refinement: filter by error/motion, join, average, copy,
  clear path, refine (re-fit markers to motion model).
- Stabilization transform per frame from anchor, autoscale factor.
- Mask rasterisation: point-in-spline-polygon + feather falloff over
  a capped grid, layer blend (merge/add/subtract/multiply), coverage.
- Export: tracking JSON + USD-style camera/points text; import JSON.

## Procedures (auto-MCP)

`blender.tracking` (state+catalogue), `blender.trackingEvaluate`
(solve/stabilization/mask readouts), `blender.trackingOperator`
(add/delete track, add marker, track step, clear, join, average,
copy, filter, solve, setup scene, add mask/layer/point, export).

## Panel

Motion Tracking sidebar section: clip fields, track list + add,
marker readout, motion model/matching selects, solve error readout,
stabilization readout, mask layers + coverage, export button.
EN/CS/SK strings.

## Honest partials

Decoded movie frames / live pattern search over real footage, full
bundle adjustment, Alembic binary writing, and clip-editor canvas
remain; matching/solve/mask maths are real over marker/patch data.
