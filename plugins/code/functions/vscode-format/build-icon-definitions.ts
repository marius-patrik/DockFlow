import { sanitizeSvg } from '@dockflow/lib/sanitize-svg';

/**
 * Custom icons → VS Code `iconDefinitions` + asset files. Each icon
 * ships as `./icons/<id>.svg` for VS Code and inline in
 * `dockflow.svgDefinitions` so a Dockflow re-import of the lone JSON
 * is lossless even without the asset files.
 */
export function buildIconDefinitions(customIcons: unknown): {
  definitions: Record<string, { iconPath: string }>;
  svgDefinitions: Record<string, string>;
  assets: { path: string; text: string }[];
} {
  const definitions: Record<string, { iconPath: string }> = {};
  const svgDefinitions: Record<string, string> = {};
  const assets: { path: string; text: string }[] = [];
  if (Array.isArray(customIcons)) {
    for (const entry of customIcons) {
      if (!entry || typeof entry !== 'object') continue;
      const icon = entry as Record<string, unknown>;
      if (typeof icon.id !== 'string' || typeof icon.svg !== 'string') continue;
      if (!icon.svg.includes('<svg')) continue;
      const svg = sanitizeSvg(icon.svg);
      definitions[icon.id] = { iconPath: `./icons/${icon.id}.svg` };
      svgDefinitions[icon.id] = svg;
      assets.push({ path: `icons/${icon.id}.svg`, text: svg });
    }
  }
  return { definitions, svgDefinitions, assets };
}
