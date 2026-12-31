import {
  type MotionPreference,
  resolveMotionPreference,
} from '@dockflow/lib/motion-preference/resolve-motion-preference';
import { useSetting } from '@dockflow/lib/settings';
import { useOsReducedMotion } from './use-os-reduced-motion';

/** Resolved motion preference, live to setting and OS changes. */
export function useMotionPreference(): MotionPreference {
  const setting = useSetting<string | undefined>('appearance.motion');
  const osReduced = useOsReducedMotion();
  return resolveMotionPreference(setting, osReduced);
}
