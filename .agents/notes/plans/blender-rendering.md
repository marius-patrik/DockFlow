# Blender Rendering & Compositor — slice 33 (§15)

Contract for the Rendering & Compositor core. Compound parity boxes
in `.agents/notes/parity/blender.md` §15 stay unchecked until every clause is
verified end-to-end (standing convention, slices 28–32); §15 lines
are annotated with what this slice lands.

## Model (`document.render`, optional, old scenes valid)

- Engine: `eevee` | `cycles` | `workbench` with per-engine settings
  (Eevee shadows/AO/bloom/DOF/motion blur/SSR/refraction/volumetrics/
  overscan; Cycles device, samples, adaptive sampling, time limit,
  seed, light paths, caustics, MIS, portals, guiding, denoising;
  Workbench studio light/matcap/colour mode/cavity/shadow/AA/outline).
- Output: resolution + percentage, aspect, border/crop, frame
  range/step/mapping, `####` path pattern, still formats + depth +
  compression, FFmpeg container/codec/rate-control/audio presets.
- Colour management: display, view transform (AgX/Filmic/Standard/
  Khronos PBR Neutral/Raw/False Colour), look, exposure, gamma.
- Film: transparent, exposure, pixel filter + width, overscan,
  motion-blur shutter; performance tiles/persistent data/simplify/
  memory limit; stereoscopy; camera panoramic/DOF/shift/sensor;
  volumetrics, hair, SSS, caustics settings; sound mixdown settings.
- Freestyle line sets/styles; light linking + shadow linking;
  shadow-catcher/holdout/light-group object lists.
- View layers: pass selection (combined/Z/mist/normal/vector/UV/
  diffuse/glossy/transmission/volume/emission/environment/shadow/
  AO/cryptomatte/denoising), AOVs, collection/material overrides,
  use-for-rendering.
- Render slots (metadata stamp) + job queue entries (frames,
  priority, status, tile progress, cancel/resume).
- Compositor: nodes (type, position, mute, params) + links.

## Engine (`src/lib/blender/rendering.ts`, pure, shared)

- `normalizeRender(document)`: junk repair, clamped values, unique
  ids, default view layer + compositor (Render Layers → Composite).
- `renderPlan(document, frame)`: effective resolution, border rect,
  tile grid, frame list + output filenames, per-view-layer pass
  list, adaptive-sample estimate, memory estimate, warnings
  (e.g. video format with single frame, transparent + JPEG).
- `applyViewTransform(rgb, settings)`: exposure/gamma + AgX/Filmic/
  Standard/PBR-Neutral/Raw/False-Colour curves.
- Compositor catalogue (input/colour/filter/vector/converter/
  output node types with sockets) and `evaluateCompositor`:
  topological evaluation over RGBA float buffers (capped size);
  genuinely implemented: Render Layers/Image/RGB/Value/Time inputs,
  Alpha Over, Mix, Invert, Hue/Sat/Value, Colour Balance,
  Tonemap, Set Alpha, Premultiply, Blur, Dilate/Erode, Pixelate,
  Glare (threshold glow), Map Range, Math, Switch, RGB to BW,
  Combine/Separate Colour, Translate/Scale/Rotate/Flip/Crop,
  Composite/Viewer/File Output/Split Viewer. Catalogue-only types
  pass through with an explicit warning, never silently.
- Job state machine: queue → running (tile progress) → done /
  cancelled → resume; priority ordering.
- Freestyle SVG export from line sets + supplied segments;
  metadata stamp text (time/date/frame/camera/scene/notes).

## Procedures (auto-MCP)

`blender.renderSettings`, `blender.renderPlan` (plan + compositor
evaluation summary), `blender.renderOperator`.

## Panel

Rendering & Compositor sidebar section: engine, resolution/%,
samples, view transform, format, film transparent, pass toggles,
view-layer add, compositor node add/list, plan readout (tiles,
frames, output filename, compositor mean colour), queue job.
Edits run server-side; readout echoes the same engine.

Honest partials: no actual Eevee/Cycles rasteriser/path tracer in
this slice — settings, plan, colour transform, compositor pixel
evaluation and job model are real; final image production stays
with the viewport/baking surfaces until a render backend lands.
OpenEXR multilayer writing, OCIO config parsing, GPU devices,
render-farm transport and several compositor node types
(keying/tracking/distortion) remain catalogue + warnings.
