import { SignInRequired } from '@/components/sign-in-required';
import { useVideoPanel } from './VideoPanel/use-video-panel';
import { VideoPanelView } from './VideoPanel/video-panel-view';

/**
 * Video panel shell: state/open/playback/control hooks and the view
 * live under ./VideoPanel/ (god-file split); this entry composes them
 * in the original order and keeps the sign-in gate.
 */
export function VideoPanel() {
  const ctx = useVideoPanel();
  if (!ctx.session) return <SignInRequired description="Sign in to play video." />;
  return <VideoPanelView ctx={ctx} />;
}
