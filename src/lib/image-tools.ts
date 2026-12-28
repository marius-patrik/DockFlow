/**
 * Slice 18 pure logic: tool inventory verification (§33).
 *
 * Every Photoshop tool is inventoried as data — parity group, default
 * shortcut, options-bar link (§30 catalogue name), backing image.*
 * procedure(s), and an honest surface flag (canvas tool, panel section,
 * or stated status for the 3D material tools whose workspace is the
 * 3D Model panel). Each tool also carries an executable probe: a small
 * deterministic pixel/geometry operation that exercises the tool's core
 * behaviour (marquee/lasso/wand masks, brush dab falloff, clone/heal
 * sampling, eraser tolerance, gradient ramp, pen anchors, shape
 * rasterisation, view transforms, fg/bg + quick-mask + screen-mode
 * state). `verifyToolInventory` runs every probe and reports per-tool
 * pass/fail with evidence, so §33 is verified by execution, not by
 * assertion. Shared by panel, server and agents (auto-MCP).
 *
 * No profile special cases: this is the Image panel's Photoshop-shaped
 * surface inside the shell customisation layer, exactly like §22–§32.
 */

/** Split into declaration parts under ./image-tools/ so no single file is a god-file. */
export {
  TOOL_INVENTORY,
  searchTools,
  toolInventorySummary,
  probeImage,
  probeFixture,
  marqueeMask,
  polygonMask,
  floodMask,
  brushDab,
  gradientRamp,
  sampleAverage,
  rulerMeasure,
  shapeMask,
  penOp,
  viewTransform,
  toolbarOp,
} from './image-tools/part-01';
export type {
  ToolSurface,
  ToolInventoryEntry,
  ProbeImage,
  Mask,
  PenAnchor,
  ToolbarState,
  ToolProbeResult,
} from './image-tools/part-01';
export { verifyTool, verifyToolInventory } from './image-tools/part-02';
