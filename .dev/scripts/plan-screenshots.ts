import {
  MAX_SURFACES,
  RULES,
  SCREENSHOT_SURFACES,
  type ScreenshotPlan,
  TOUR_FILES,
} from './pr-screenshots';

export function planScreenshots(files: string[]): ScreenshotPlan {
  const wanted = new Set<string>();
  const uiFiles: string[] = [];
  for (const file of files) {
    const rule = RULES.find((r) => file.startsWith(r.prefix));
    if (!rule) continue;
    uiFiles.push(file);
    for (const id of rule.surfaces) wanted.add(id);
  }
  const ordered = SCREENSHOT_SURFACES.filter((s) => wanted.has(s.id));
  return {
    surfaces: ordered.slice(0, MAX_SURFACES),
    omitted: ordered.slice(MAX_SURFACES).map((s) => s.id),
    uiFiles,
    keepTour: files.some((file) => TOUR_FILES.some((prefix) => file.startsWith(prefix))),
  };
}
