import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { APP_VERSION } from '@/lib/help/app-version';
import { formatAppVersion } from '@/lib/help/format-app-version';
import { openPanel } from '@/lib/layout';
import { useSetting } from '@/lib/use-setting';
import type { ShellElementProps } from './part-01';

/** App version readout (.agents/requirements/app-version-display.md): Dockflow
 *  title bar + VS Code status bar by default (layer data), format from
 *  general.appVersionFormat, click opens Settings where the version
 *  always shows. */
export function AppVersionElement({ region }: ShellElementProps) {
  const format = useSetting<unknown>('general.appVersionFormat');
  const text = formatAppVersion(format, APP_VERSION);
  if (!text) return null;
  return (
    <Tip content={`Dockflow ${APP_VERSION} — open Settings`}>
      <Button
        variant="plain"
        size="none"
        type="button"
        data-app-version=""
        onClick={() => openPanel('settings')}
        className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums hover:text-foreground ${
          region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
        }`}
      >
        {text}
      </Button>
    </Tip>
  );
}
