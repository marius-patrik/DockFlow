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

export type {
  Mask,
  PenAnchor,
  ProbeImage,
  ToolbarState,
  ToolInventoryEntry,
  ToolProbeResult,
  ToolSurface,
} from './image-tools/part-01';
/** Split into declaration parts under ./image-tools/ so no single file is a god-file. */
export {
  brushDab,
  floodMask,
  gradientRamp,
  marqueeMask,
  penOp,
  polygonMask,
  probeFixture,
  probeImage,
  rulerMeasure,
  sampleAverage,
  searchTools,
  shapeMask,
  TOOL_INVENTORY,
  toolbarOp,
  toolInventorySummary,
  viewTransform,
} from './image-tools/part-01';
export { verifyTool, verifyToolInventory } from './image-tools/part-02';
