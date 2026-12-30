import type { ShellRegionId } from '@/lib/shell-layout';
import { ActivityBarOmnibarField } from './Omnibar-activity-bar-omnibar-field';
import { OmnibarBar } from './Omnibar-omnibar-bar';

/** Omnibar as a shell-layout element, rendered for whichever region it
 * was placed in (location setting only seeds the initial placement). */
export function ShellOmnibar({ region }: { region: ShellRegionId }) {
  if (region === 'sidebar') return <ActivityBarOmnibarField inSidebar />;
  if (region === 'statusbar') return <OmnibarBar variant="statusbar" />;
  return <OmnibarBar variant="header" />;
}
