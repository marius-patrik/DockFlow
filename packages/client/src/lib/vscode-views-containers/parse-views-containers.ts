import {
  BUILTIN_VIEW_CONTAINER_IDS,
  type ParsedViewsContainers,
  VIEWS_CONTAINER_LOCATIONS,
  type ViewsContainer,
  type ViewsContainerIcon,
  type ViewsContainerLocation,
  type ViewsContainersIssue,
} from './views-containers-types';

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const CODICON_PATTERN = /^\$\(([A-Za-z0-9-]+)\)$/;
const KNOWN_FIELDS = new Set(['id', 'title', 'icon', 'when']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Icon rules follow VS Code: an icon is either a `$(codicon)`
 * reference or a relative path inside the extension (.svg/.png) —
 * absolute paths and `..` escapes are refused.
 */
function parseIcon(raw: unknown): ViewsContainerIcon | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const value = raw.trim();
  const codicon = CODICON_PATTERN.exec(value);
  if (codicon?.[1]) return { kind: 'codicon', id: codicon[1] };
  if (value.startsWith('$(')) return null;
  if (value.startsWith('/') || value.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(value)) {
    return null;
  }
  if (value.split(/[\\/]/).includes('..')) return null;
  if (!/\.(svg|png)$/i.test(value)) return null;
  return { kind: 'path', path: value };
}

/**
 * Parse one extension's `contributes.viewsContainers` value,
 * fail-closed: invalid entries are excluded and named in `issues`,
 * valid entries keep declaration order (locations in activitybar/
 * panel/secondarySidebar order, as VS Code presents them).
 * Activity-bar and secondary-sidebar containers need an icon (they
 * are reached by it); a panel container's icon is optional.
 */
export function parseViewsContainers(input: unknown, extensionId?: string): ParsedViewsContainers {
  const containers: ViewsContainer[] = [];
  const issues: ViewsContainersIssue[] = [];
  if (input === undefined) return { containers, issues };
  if (!isRecord(input)) {
    issues.push({
      code: 'not-an-object',
      message: 'contributes.viewsContainers must be an object keyed by location',
    });
    return { containers, issues };
  }
  for (const key of Object.keys(input)) {
    if (!(VIEWS_CONTAINER_LOCATIONS as string[]).includes(key)) {
      issues.push({
        code: 'unknown-location',
        message: `Unknown viewsContainers location: ${key} (expected activitybar, panel or secondarySidebar)`,
        location: key,
      });
    }
  }
  const seen = new Set<string>();
  for (const location of VIEWS_CONTAINER_LOCATIONS) {
    const rawList = input[location];
    if (rawList === undefined) continue;
    if (!Array.isArray(rawList)) {
      issues.push({
        code: 'location-not-array',
        message: `viewsContainers.${location} must be an array`,
        location,
      });
      continue;
    }
    for (const raw of rawList) {
      const container = parseEntry(raw, location, extensionId, issues);
      if (!container) continue;
      if (seen.has(container.id)) {
        issues.push({
          code: 'duplicate-id',
          message: `Duplicate view container id: ${container.id}`,
          id: container.id,
          location,
        });
        continue;
      }
      seen.add(container.id);
      containers.push(container);
    }
  }
  return { containers, issues };
}

/** Validate one entry; pushes named issues, returns null when excluded. */
function parseEntry(
  raw: unknown,
  location: ViewsContainerLocation,
  extensionId: string | undefined,
  issues: ViewsContainersIssue[],
): ViewsContainer | null {
  if (!isRecord(raw)) {
    issues.push({
      code: 'entry-not-object',
      message: `viewsContainers.${location} entry must be an object`,
      location,
    });
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  for (const field of Object.keys(raw)) {
    if (!KNOWN_FIELDS.has(field)) {
      issues.push({
        code: 'unknown-field',
        message: `viewsContainers.${location} entry ${id || '(no id)'} has unknown field: ${field}`,
        ...(id ? { id } : {}),
        location,
      });
    }
  }
  if (!ID_PATTERN.test(id)) {
    issues.push({
      code: 'invalid-id',
      message: `Invalid view container id: ${JSON.stringify(raw.id)}`,
      location,
    });
    return null;
  }
  if ((BUILTIN_VIEW_CONTAINER_IDS as readonly string[]).includes(id)) {
    issues.push({
      code: 'reserved-id',
      message: `View container id ${id} is a built-in container and cannot be redeclared`,
      id,
      location,
    });
    return null;
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (title === '') {
    issues.push({
      code: 'missing-title',
      message: `View container ${id} has no title`,
      id,
      location,
    });
    return null;
  }
  const icon = parseEntryIcon(raw, id, location, issues);
  if (icon === null) return null;
  let when: string | undefined;
  if (raw.when !== undefined) {
    if (typeof raw.when !== 'string' || raw.when.trim() === '') {
      issues.push({
        code: 'invalid-when',
        message: `View container ${id} has an invalid when clause`,
        id,
        location,
      });
      return null;
    }
    when = raw.when.trim();
  }
  return {
    id,
    title,
    location,
    ...(icon ? { icon } : {}),
    ...(when ? { when } : {}),
    ...(extensionId ? { extensionId } : {}),
  };
}

/** Icon is required outside the panel; null means excluded. */
function parseEntryIcon(
  raw: Record<string, unknown>,
  id: string,
  location: ViewsContainerLocation,
  issues: ViewsContainersIssue[],
): ViewsContainerIcon | undefined | null {
  if (raw.icon === undefined) {
    if (location === 'panel') return undefined;
    issues.push({
      code: 'missing-icon',
      message: `View container ${id} in ${location} needs an icon`,
      id,
      location,
    });
    return null;
  }
  const parsed = parseIcon(raw.icon);
  if (!parsed) {
    issues.push({
      code: 'invalid-icon',
      message: `View container ${id} has an invalid icon: ${JSON.stringify(raw.icon)}`,
      id,
      location,
    });
    return null;
  }
  return parsed;
}
