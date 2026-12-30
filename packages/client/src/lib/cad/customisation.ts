import type { CadDesign, CadMousePreset, CadPreferences, CadWorkspaceId } from '../cad-types';

export interface CadCommand {
  id: string;
  label: string;
  workspace: CadWorkspaceId;
  /** Fusion-default binding (shell format; '' = unbound by default). */
  defaultBinding: string;
}

export const CAD_COMMANDS: CadCommand[] = [
  { id: 'cad.sketch.line', label: 'Line', workspace: 'sketch', defaultBinding: 'l' },
  { id: 'cad.sketch.circle', label: 'Circle', workspace: 'sketch', defaultBinding: 'c' },
  { id: 'cad.sketch.rectangle', label: 'Rectangle', workspace: 'sketch', defaultBinding: 'r' },
  { id: 'cad.sketch.arc', label: 'Arc', workspace: 'sketch', defaultBinding: 'a' },
  {
    id: 'cad.sketch.dimension',
    label: 'Sketch dimension',
    workspace: 'sketch',
    defaultBinding: 'd',
  },
  { id: 'cad.sketch.close', label: 'Close profile', workspace: 'sketch', defaultBinding: '' },
  { id: 'cad.solid.extrude', label: 'Extrude', workspace: 'solid', defaultBinding: 'e' },
  { id: 'cad.solid.pressPull', label: 'Press/pull', workspace: 'solid', defaultBinding: 'q' },
  { id: 'cad.solid.revolve', label: 'Revolve', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.fillet', label: 'Fillet', workspace: 'solid', defaultBinding: 'f' },
  { id: 'cad.solid.chamfer', label: 'Chamfer', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.hole', label: 'Hole', workspace: 'solid', defaultBinding: 'h' },
  { id: 'cad.solid.box', label: 'Box', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.cylinder', label: 'Cylinder', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.mirror', label: 'Mirror', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.pattern', label: 'Pattern', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.inspect.measure', label: 'Measure', workspace: 'inspect', defaultBinding: 'i' },
  { id: 'cad.assemble.joint', label: 'Joint', workspace: 'assemble', defaultBinding: 'j' },
  { id: 'cad.design.new', label: 'New design', workspace: 'design', defaultBinding: '' },
  { id: 'cad.design.save', label: 'Save design', workspace: 'design', defaultBinding: 'mod+s' },
  { id: 'cad.shortcutBar', label: 'Shortcut bar', workspace: 'design', defaultBinding: 's' },
  {
    id: 'cad.electronics.fit',
    label: 'Enclosure fit check',
    workspace: 'electronics',
    defaultBinding: '',
  },
];

export const CAD_WORKSPACES: Array<{ id: CadWorkspaceId; label: string }> = [
  { id: 'design', label: 'Design' },
  { id: 'sketch', label: 'Sketch' },
  { id: 'solid', label: 'Solid' },
  { id: 'surface', label: 'Surface' },
  { id: 'form', label: 'Form' },
  { id: 'sheet-metal', label: 'Sheet Metal' },
  { id: 'assemble', label: 'Assemble' },
  { id: 'inspect', label: 'Inspect' },
  { id: 'electronics', label: 'Electronics' },
];

export const MOUSE_PRESETS: Record<
  CadMousePreset,
  { label: string; orbit: string; pan: string; zoom: string; select: string }
> = {
  fusion: {
    label: 'Fusion',
    orbit: 'Shift+middle-drag',
    pan: 'Middle-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
  solidworks: {
    label: 'SolidWorks',
    orbit: 'Middle-drag',
    pan: 'Ctrl+middle-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
  inventor: {
    label: 'Inventor',
    orbit: 'F4+left-drag',
    pan: 'Middle-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
  tinkercad: {
    label: 'Tinkercad',
    orbit: 'Right-drag',
    pan: 'Shift+right-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
};

export const DEFAULT_CAD_PREFERENCES: CadPreferences = {
  units: 'mm',
  precision: 2,
  graphicsQuality: 'high',
  autosaveIntervalSec: 300,
  defaultMaterialId: 'aluminium-6061',
  defaultAppearanceId: '',
  threadStandard: 'iso-metric',
  sketchInference: true,
  sketchSnapping: true,
  snapIncrementMm: 1,
  angleSnapDeg: 5,
  viewportBackground: '',
  viewportEdgeColour: '',
};

export interface CadScriptResult {
  design: CadDesign;
  output: string[];
  errors: string[];
  /** Operations performed, for macro recording. */
  operations: string[];
}

export const SCRIPT_HELP = [
  'design.add_box(name, x, y, z)          # primitive box, size mm',
  'design.add_cylinder(name, radius, height)',
  'design.set_parameter(name, value)      # user parameter',
  'design.suppress(feature_name) / design.unsuppress(feature_name)',
  'design.rename_feature(old, new)',
  'print(design.features) / print(design.parameters)',
].join('\n');

export { SCRIPT_HELP as CAD_SCRIPT_HELP };
