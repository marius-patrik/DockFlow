import {
  COMPONENT_NAME_PLUGIN,
  LIB_COMPONENT_DIRS,
  LIB_SEGMENTS,
  PANEL_PLUGIN,
  type PackageTarget,
  SHELL_COMPONENT_FILES,
} from './package-inventory';
import { domainPlugin } from './package-inventory-domain-plugin';
import { pluginTarget } from './package-inventory-plugin-target';
import { SPLIT_FILE_TARGET_BY_PATH } from './package-inventory-split-files';

function classifyPanel(segment: string): PackageTarget {
  if (segment === 'AGENTS.md') return 'packages/client';
  let best: string | undefined;
  for (const key of Object.keys(PANEL_PLUGIN)) {
    if (segment.startsWith(key) && (best === undefined || key.length > best.length)) {
      best = key;
    }
  }
  if (best !== undefined) return pluginTarget(PANEL_PLUGIN[best] as string);
  const domain = domainPlugin(segment);
  if (domain !== undefined) return pluginTarget(domain);
  if (segment.startsWith('use-')) {
    const hookDomain = domainPlugin(segment.slice(4).split('-panel')[0] as string);
    if (hookDomain !== undefined) return pluginTarget(hookDomain);
  }
  return 'unmapped';
}

function classifyComponent(parts: string[]): PackageTarget {
  const segment = parts[1] as string;
  if (LIB_COMPONENT_DIRS.has(segment)) return 'packages/lib';
  const domain = domainPlugin(segment);
  if (domain !== undefined) return pluginTarget(domain);
  for (const [prefix, plugin] of COMPONENT_NAME_PLUGIN) {
    if (segment.startsWith(prefix)) return pluginTarget(plugin);
  }
  if (parts.length === 2 && SHELL_COMPONENT_FILES.has(segment)) return 'packages/lib';
  return 'unmapped';
}

function classifyLib(segment: string): PackageTarget {
  // The settings/theme engines live in lib; the Appearance and
  // layout-editor panels are plugins. Language/icon packs are
  // resourcepack layers.
  if (segment.startsWith('theme-var-editor')) return pluginTarget('appearance');
  // declarative-layout is the shared shell engine (packages/lib,
  // in LIB_SEGMENTS); layout* is the layout-editor plugin.
  if (segment.startsWith('layout')) {
    return pluginTarget('layout');
  }
  if (segment.startsWith('language-pack') || segment.startsWith('icon-pack')) {
    return 'resourcepacks/dockflow';
  }
  if (LIB_SEGMENTS.has(segment)) return 'packages/lib';
  const domain = domainPlugin(segment);
  if (domain !== undefined) return pluginTarget(domain);
  return 'unmapped';
}

/**
 * Classify one path relative to packages/client/src/ (POSIX
 * separators) to its extraction target.
 */
export function classifyClientFile(relativePath: string): PackageTarget {
  const splitTarget = SPLIT_FILE_TARGET_BY_PATH.get(relativePath);
  if (splitTarget !== undefined) return splitTarget as PackageTarget;
  const parts = relativePath.split('/');
  const head = parts[0] as string;
  // db lives inside packages/server; i18n strings split per
  // resourcepack, starting with the dockflow pack.
  if (head === 'db') return 'packages/server';
  if (head === 'i18n') return 'resourcepacks/dockflow';
  if (parts.length === 1 || head === 'hooks' || head === 'store') return 'packages/client';
  if (head === 'panels') return classifyPanel(parts[1] as string);
  if (head === 'components') return classifyComponent(parts);
  if (head === 'lib') return classifyLib(parts[1] as string);
  return 'unmapped';
}
