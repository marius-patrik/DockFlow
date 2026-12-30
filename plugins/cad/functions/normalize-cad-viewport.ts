import { defaultCadViewport } from './default-cad-viewport';
import { normalize } from './normalize';
import { CAD_DISPLAY_STYLES, CAD_SELECTION_FILTERS, COLOUR, HOME_POSE } from './viewport';
import { clamp } from './viewport-clamp';
import { isVec3 } from './viewport-is-vec3';
import type {
  CadCameraPose,
  CadDisplayStyle,
  CadNamedView,
  CadSelectionFilter,
  CadViewportState,
} from './viewport-types';

function normalizePose(raw: unknown, fallback: CadCameraPose): CadCameraPose {
  const pose = (raw ?? {}) as Partial<CadCameraPose>;
  return {
    direction: isVec3(pose.direction) ? normalize(pose.direction) : fallback.direction,
    up: isVec3(pose.up) ? normalize(pose.up) : fallback.up,
    target: isVec3(pose.target) ? pose.target : fallback.target,
    distance:
      typeof pose.distance === 'number' && Number.isFinite(pose.distance)
        ? clamp(pose.distance, 1, 100000)
        : fallback.distance,
  };
}

function colour(value: unknown, fallback: string): string {
  return typeof value === 'string' && COLOUR.test(value) ? value.toLowerCase() : fallback;
}

function stringList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((v): v is string => typeof v === 'string' && v.length <= 200)),
  ].slice(0, cap);
}

/** Junk-tolerant repair; absent state = stock viewport. */
export function normalizeCadViewport(raw: unknown): CadViewportState {
  const base = defaultCadViewport();
  if (!raw || typeof raw !== 'object') return base;
  const v = raw as Partial<CadViewportState>;
  const namedViews: CadNamedView[] = Array.isArray(v.namedViews)
    ? v.namedViews
        .filter(
          (view): view is CadNamedView =>
            !!view && typeof view.id === 'string' && typeof view.name === 'string',
        )
        .slice(0, 100)
        .map((view) => ({
          id: view.id.slice(0, 100),
          name: view.name.slice(0, 120),
          pose: normalizePose(view.pose, HOME_POSE),
          workspace: ['design', 'render', 'animation'].includes(view.workspace)
            ? view.workspace
            : 'design',
        }))
    : [];
  return {
    pose: normalizePose(v.pose, HOME_POSE),
    homePose: normalizePose(v.homePose, HOME_POSE),
    namedViews,
    cameraMode: v.cameraMode === 'orthographic' ? 'orthographic' : 'perspective',
    focalLength:
      typeof v.focalLength === 'number' && Number.isFinite(v.focalLength)
        ? clamp(v.focalLength, 10, 300)
        : base.focalLength,
    orbitMode: ['free', 'turntable', 'constrained'].includes(v.orbitMode ?? '')
      ? (v.orbitMode as CadViewportState['orbitMode'])
      : 'free',
    displayStyle: CAD_DISPLAY_STYLES.includes(v.displayStyle as CadDisplayStyle)
      ? (v.displayStyle as CadDisplayStyle)
      : base.displayStyle,
    hiddenLineQuality: ['low', 'medium', 'high'].includes(v.hiddenLineQuality ?? '')
      ? (v.hiddenLineQuality as CadViewportState['hiddenLineQuality'])
      : 'medium',
    background: colour(v.background, base.background),
    backgroundGradient: v.backgroundGradient === true,
    gridVisible: v.gridVisible !== false,
    gridSpacing:
      typeof v.gridSpacing === 'number' && Number.isFinite(v.gridSpacing)
        ? clamp(v.gridSpacing, 0.1, 10000)
        : base.gridSpacing,
    originVisible: v.originVisible !== false,
    groundVisible: v.groundVisible === true,
    shadowsVisible: v.shadowsVisible === true,
    componentColourCycling: v.componentColourCycling === true,
    bodyOpacity:
      typeof v.bodyOpacity === 'number' && Number.isFinite(v.bodyOpacity)
        ? clamp(v.bodyOpacity, 0.05, 1)
        : 1,
    sectionEnabled: v.sectionEnabled === true,
    sectionAxis: ['x', 'y', 'z'].includes(v.sectionAxis ?? '')
      ? (v.sectionAxis as CadViewportState['sectionAxis'])
      : 'x',
    sectionOffset:
      typeof v.sectionOffset === 'number' && Number.isFinite(v.sectionOffset)
        ? clamp(v.sectionOffset, -100000, 100000)
        : 0,
    sectionFlipped: v.sectionFlipped === true,
    sectionCapColour: colour(v.sectionCapColour, base.sectionCapColour),
    hiddenIds: stringList(v.hiddenIds, 1000),
    selectionFilter: CAD_SELECTION_FILTERS.includes(v.selectionFilter as CadSelectionFilter)
      ? (v.selectionFilter as CadSelectionFilter)
      : 'bodies',
    selectionSets: Array.isArray(v.selectionSets)
      ? v.selectionSets
          .filter((set) => !!set && typeof set.id === 'string' && typeof set.name === 'string')
          .slice(0, 100)
          .map((set) => ({
            id: set.id.slice(0, 100),
            name: set.name.slice(0, 120),
            memberIds: stringList(set.memberIds, 1000),
          }))
      : [],
    treeFilter: typeof v.treeFilter === 'string' ? v.treeFilter.slice(0, 200) : '',
    treeCollapsedIds: stringList(v.treeCollapsedIds, 1000),
  };
}
