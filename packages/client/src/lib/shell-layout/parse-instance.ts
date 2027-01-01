import { isRecord } from './is-record';
import {
  isElementAllowedInBar,
  SHELL_ELEMENT_MAP,
  type ShellBarInstance,
  type ShellElementDef,
  type ShellElementInstance,
  type ShellRegionId,
} from './shell-element-catalogue';

/**
 * Fixed-content elements (no declared shrink, or a declared 0 such as
 * app-version) keep their intrinsic width even in stored layouts
 * written before the contract existed, whose instances still carry
 * the old flexShrink: 1 default (#1853/#1854). Only registry-declared
 * flexible absorbers keep a stored, user-chosen shrink.
 */
function flexShrinkFor(def: ShellElementDef, raw: unknown): number {
  const declared = def.defaultFlexShrink;
  if (!declared) return 0;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : declared;
}

export function parseInstance(
  raw: unknown,
  region: ShellRegionId,
  index: number,
  bar?: ShellBarInstance,
): ShellElementInstance | null {
  if (!isRecord(raw)) return null;
  const elementId = typeof raw.elementId === 'string' ? raw.elementId : '';
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def) return null;
  if (bar ? !isElementAllowedInBar(elementId, bar) : !def.allowedRegions.includes(region))
    return null;
  // Missing ids derive deterministically (element + region + position):
  // parseShellLayout runs on every settings write and ids are React keys.
  const instanceId =
    typeof raw.instanceId === 'string' && raw.instanceId
      ? raw.instanceId
      : `${elementId}@${region}-${index}`;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const style = isRecord(raw.style) ? raw.style : {};
  const props = isRecord(raw.props) ? raw.props : {};
  return {
    instanceId,
    elementId,
    flexGrow: num(raw.flexGrow, def.defaultFlexGrow ?? 0),
    flexShrink: flexShrinkFor(def, raw.flexShrink),
    flexBasis: typeof raw.flexBasis === 'string' && raw.flexBasis ? raw.flexBasis : 'auto',
    align:
      raw.align === 'start' ||
      raw.align === 'center' ||
      raw.align === 'end' ||
      raw.align === 'stretch'
        ? raw.align
        : 'auto',
    style: {
      ...(typeof style.background === 'string' && style.background
        ? { background: style.background }
        : {}),
      ...(typeof style.padding === 'number' ? { padding: style.padding } : {}),
      ...(typeof style.radius === 'number' ? { radius: style.radius } : {}),
      ...(typeof style.opacity === 'number' ? { opacity: style.opacity } : {}),
      ...(style.marginAuto === true ? { marginAuto: true } : {}),
      ...(typeof style.margin === 'number' ? { margin: style.margin } : {}),
      ...(typeof style.borderWidth === 'number' ? { borderWidth: style.borderWidth } : {}),
      ...(typeof style.borderColor === 'string' && style.borderColor
        ? { borderColor: style.borderColor }
        : {}),
      ...(typeof style.gap === 'number' ? { gap: style.gap } : {}),
      ...(typeof style.fontSize === 'number' ? { fontSize: style.fontSize } : {}),
      ...(typeof style.fontWeight === 'number' ? { fontWeight: style.fontWeight } : {}),
    },
    ...(typeof props.text === 'string' || typeof props.action === 'string'
      ? {
          props: {
            ...(typeof props.text === 'string' ? { text: props.text } : {}),
            ...(typeof props.action === 'string' ? { action: props.action } : {}),
          },
        }
      : {}),
  };
}
