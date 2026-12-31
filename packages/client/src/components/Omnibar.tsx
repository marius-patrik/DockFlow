export type OmnibarVariant = 'header' | 'statusbar' | 'activity-bar' | 'floating';

export const FLOATING_POS_KEY = 'dockflow-omnibar-pos';

export interface FloatingPos {
  x: number;
  y: number;
}
export { ActivityBarOmnibar } from './activity-bar-omnibar';
export { CommandCentre } from './command-centre';
export { FloatingOmnibar } from './floating-omnibar';
export { ShellOmnibar } from './shell-omnibar';
