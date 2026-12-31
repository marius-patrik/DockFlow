import { SignInRequired } from '@dockflow/lib/components/PanelStates';
import { MusicPanelContent } from './MusicPanel/music-panel-content';
import { MusicPanelSidebar } from './MusicPanel/music-panel-sidebar';
import { MusicPanelViews } from './MusicPanel/music-panel-views';
import { useMusicPanel } from './MusicPanel/use-music-panel';

/**
 * Music panel shell: state/playback/shell hooks and view sections live
 * under ./MusicPanel/ (god-file split); this entry composes them in the
 * original order and keeps the sign-in gate.
 */
export function MusicPanel() {
  const ctx = useMusicPanel();
  const { musicCommandBindings, session, t } = ctx;
  if (!session) return <SignInRequired description={t('music.title')} />;
  return (
    <div className="flex h-full min-h-0">
      {musicCommandBindings}
      <MusicPanelSidebar ctx={ctx} />
      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-4">
        <MusicPanelContent ctx={ctx} />
        <MusicPanelViews ctx={ctx} />
      </main>
    </div>
  );
}
