import type { ShellElementInstance, ShellRegionId } from '@/lib/shell-layout';

export interface ShellElementProps {
  region: ShellRegionId;
  instance: ShellElementInstance;
}
