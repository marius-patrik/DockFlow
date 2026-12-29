/** Screenshot regression matrix (§23): panel × state × profile × width. */
export interface ScreenshotCase {
  id: string;
  panel: string;
  state: 'empty' | 'loaded' | 'error';
  profile: string;
  width: number;
}

export function screenshotMatrix(panels: string[]): ScreenshotCase[] {
  const states: ScreenshotCase['state'][] = ['empty', 'loaded', 'error'];
  const profiles = ['dockflow', 'vscode', 'claude', 'macos', 'windows'];
  const widths = [1600, 1024, 480];
  const cases: ScreenshotCase[] = [];
  for (const panel of ['shell', ...panels])
    for (const state of states)
      for (const profile of profiles)
        for (const width of widths)
          cases.push({
            id: `${panel}-${state}-${profile}-${width}`,
            panel,
            state,
            profile,
            width,
          });
  return cases;
}
