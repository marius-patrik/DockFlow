import {
  CompassIcon,
  DatabaseIcon,
  FilePenLineIcon,
  FileTextIcon,
  FolderTreeIcon,
  GitBranchIcon,
  GithubIcon,
  KeyIcon,
  MessageSquareIcon,
  SettingsIcon,
  TerminalIcon,
  WorkflowIcon,
} from 'lucide-animated';
import { animatedIcon } from '@/components/AnimatedIcon';
import type { PanelId } from '@/lib/layout';

export type AnimatedIcon = ReturnType<typeof animatedIcon>;

export const PANEL_ICONS: Record<PanelId, AnimatedIcon> = {
  files: animatedIcon(FolderTreeIcon, 'FolderTree'),
  git: animatedIcon(GitBranchIcon, 'GitBranch'),
  github: animatedIcon(GithubIcon, 'Github'),
  editor: animatedIcon(FilePenLineIcon, 'FilePenLine'),
  flow: animatedIcon(WorkflowIcon, 'Workflow'),
  data: animatedIcon(DatabaseIcon, 'Database'),
  chat: animatedIcon(MessageSquareIcon, 'MessageSquare'),
  browser: animatedIcon(CompassIcon, 'Compass'),
  keychain: animatedIcon(KeyIcon, 'Key'),
  document: animatedIcon(FileTextIcon, 'FileText'),
  terminal: animatedIcon(TerminalIcon, 'Terminal'),
  settings: animatedIcon(SettingsIcon, 'Settings'),
};
