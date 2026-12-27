import {
  BlocksIcon,
  DatabaseIcon,
  FilePenLineIcon,
  FolderTreeIcon,
  GitBranchIcon,
  GithubIcon,
  LayoutGridIcon,
  ListIcon,
  SettingsIcon,
  TerminalIcon,
  WorkflowIcon,
} from 'lucide-animated';
import type { ComponentType } from 'react';
import type { PanelId } from '@/lib/layout';

export type AnimatedIcon = ComponentType<{
  size?: number;
  animateOnHover?: boolean;
  className?: string;
}>;

export const PANEL_ICONS: Record<PanelId, AnimatedIcon> = {
  overview: LayoutGridIcon,
  files: FolderTreeIcon,
  git: GitBranchIcon,
  github: GithubIcon,
  editor: FilePenLineIcon,
  flow: WorkflowIcon,
  data: DatabaseIcon,
  terminal: TerminalIcon,
  components: BlocksIcon,
  virtual: ListIcon,
  settings: SettingsIcon,
};
