import { cn } from 'cn';
import {
  BoxIcon,
  CompassIcon,
  DatabaseIcon,
  FilePenLineIcon,
  FileTextIcon,
  FolderTreeIcon,
  GitBranchIcon,
  GithubIcon,
  KeyIcon,
  MessageSquareIcon,
  PenToolIcon,
  SettingsIcon,
  TerminalIcon,
  WorkflowIcon,
} from 'lucide-animated';
import {
  Box,
  CircleAlert,
  CircuitBoard,
  Clapperboard,
  Compass,
  Database,
  FilePenLine,
  FileText,
  FolderTree,
  GitBranch,
  Image,
  KeyRound,
  MessageSquare,
  Music2,
  PenTool,
  Presentation,
  Settings,
  Table2,
  Terminal,
  Workflow,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { animatedIcon, type IconProps } from '@/components/AnimatedIcon';
import { CustomSvgIcon } from '@/components/CustomSvgIcon';
import { ImagePanelIcon } from '@/components/ImagePanelIcon';
import { siGithub } from '@/lib/brand-icons';
import { iconSizeTokenClass } from '@/lib/icon-size-token';
import { type IconTheme, uiIconColorStyle, useIconTheme } from '@/lib/icon-theme';
import type { PanelId } from '@/lib/layout';

/**
 * Panel icons honour the icon theme (ui-icons.json layer): pack
 * (animated/static), per-panel mapping overrides, custom uploaded SVGs,
 * colour mode/tint, size and stroke. Consumers keep using PANEL_ICONS[id]
 * as a component; resolution happens inside.
 */
export type AnimatedIcon = ComponentType<IconProps>;

const ANIMATED: Record<string, AnimatedIcon> = {
  box: animatedIcon(BoxIcon, 'Box'),
  compass: animatedIcon(CompassIcon, 'Compass'),
  database: animatedIcon(DatabaseIcon, 'Database'),
  'file-pen-line': animatedIcon(FilePenLineIcon, 'FilePenLine'),
  'file-text': animatedIcon(FileTextIcon, 'FileText'),
  'folder-tree': animatedIcon(FolderTreeIcon, 'FolderTree'),
  'git-branch': animatedIcon(GitBranchIcon, 'GitBranch'),
  github: animatedIcon(GithubIcon, 'Github'),
  key: animatedIcon(KeyIcon, 'Key'),
  'message-square': animatedIcon(MessageSquareIcon, 'MessageSquare'),
  settings: animatedIcon(SettingsIcon, 'Settings'),
  terminal: animatedIcon(TerminalIcon, 'Terminal'),
  workflow: animatedIcon(WorkflowIcon, 'Workflow'),
  presentation: animatedIcon(WorkflowIcon, 'Presentation'),
  table: animatedIcon(WorkflowIcon, 'Table'),
  image: ImagePanelIcon,
  'pen-tool': animatedIcon(PenToolIcon, 'PenTool'),
  'circuit-board': animatedIcon(WorkflowIcon, 'CircuitBoard'),
  music: animatedIcon(WorkflowIcon, 'Music'),
  clapperboard: animatedIcon(WorkflowIcon, 'Clapperboard'),
};

const STATIC: Record<string, ComponentType<IconProps>> = {
  box: Box,
  compass: Compass,
  database: Database,
  'file-pen-line': FilePenLine,
  'file-text': FileText,
  'folder-tree': FolderTree,
  'git-branch': GitBranch,
  // lucide-react dropped brand glyphs; static GitHub uses Simple Icons.
  github: ({ size, className, style }: IconProps) => (
    <svg
      viewBox="0 0 24 24"
      data-icon=""
      className={cn(
        !/(?:^|[\s:])(?:size-|[hw]-)/.test(className ?? '') && iconSizeTokenClass(size),
        className,
      )}
      style={{ fill: 'currentColor', ...style }}
      aria-hidden="true"
    >
      <path d={siGithub.path} />
    </svg>
  ),
  key: KeyRound,
  'message-square': MessageSquare,
  settings: Settings,
  terminal: Terminal,
  workflow: Workflow,
  presentation: Presentation,
  table: Table2,
  image: Image,
  'pen-tool': PenTool,
  'circuit-board': CircuitBoard,
  music: Music2,
  clapperboard: Clapperboard,
  'circle-alert': CircleAlert,
};

export const PANEL_ICON_NAMES = Object.keys(ANIMATED);

const DEFAULT_PANEL_ICON: Record<PanelId, string> = {
  files: 'folder-tree',
  git: 'git-branch',
  github: 'github',
  flow: 'workflow',
  data: 'database',
  chat: 'message-square',
  browser: 'compass',
  keychain: 'key',
  document: 'file-text',
  illustrator: 'pen-tool',
  slide: 'presentation',
  sheet: 'table',
  image: 'image',
  terminal: 'terminal',
  problems: 'circle-alert',
  remote: 'compass',
  blender: 'box',
  kicad: 'circuit-board',
  cad: 'box',
  music: 'music',
  video: 'clapperboard',
  settings: 'settings',
};

function panelIconComponent(panelId: PanelId): AnimatedIcon {
  // biome-ignore lint/correctness/noComponentHookFactories: factory runs once at module load per panel id
  function PanelIcon(props: IconProps) {
    const theme: IconTheme = useIconTheme();
    const mapping = theme.panelMappings[panelId];
    const iconName = mapping?.icon ?? DEFAULT_PANEL_ICON[panelId];
    const size = props.size ?? theme.size;
    const colorStyle = uiIconColorStyle(theme, mapping?.color);
    if (iconName.startsWith('custom:')) {
      const custom = theme.customIcons.find((entry) => entry.id === iconName.slice(7));
      if (custom) {
        return (
          <CustomSvgIcon
            svg={custom.svg}
            size={size}
            className={props.className}
            color={colorStyle.color}
          />
        );
      }
    }
    const Icon =
      theme.uiPack === 'static'
        ? (STATIC[iconName] ?? STATIC[DEFAULT_PANEL_ICON[panelId]])
        : (ANIMATED[iconName] ?? ANIMATED[DEFAULT_PANEL_ICON[panelId]]);
    // `animateOnHover` is an AnimatedIcon-wrapper prop: the static
    // lucide-react glyphs spread unknown props onto the <svg>, which
    // React rejects in the console. Only the animated pack receives it.
    const { animateOnHover, ...rest } = props;
    const sizedByClass =
      props.className !== undefined && /(?:^|[\s:])(?:size-|[hw]-)/.test(props.className);
    return (
      <Icon
        {...rest}
        {...(theme.uiPack === 'static' ? {} : { animateOnHover })}
        size={size}
        className={cn(!sizedByClass && iconSizeTokenClass(size), props.className)}
        strokeWidth={props.strokeWidth ?? theme.strokeWidth}
        style={{ ...colorStyle, ...props.style }}
      />
    );
  }
  PanelIcon.displayName = `PanelIcon(${panelId})`;
  return PanelIcon;
}

export const PANEL_ICONS: Record<PanelId, AnimatedIcon> = Object.fromEntries(
  (Object.keys(DEFAULT_PANEL_ICON) as PanelId[]).map((id) => [id, panelIconComponent(id)]),
) as Record<PanelId, AnimatedIcon>;
    const isStatic = theme.uiPack === 'static';
    const Icon = isStatic
      ? (STATIC[iconName] ?? STATIC[DEFAULT_PANEL_ICON[panelId]])
      : (ANIMATED[iconName] ?? ANIMATED[DEFAULT_PANEL_ICON[panelId]]);
    const { animateOnHover, ...iconProps } = props;
        {...iconProps}
        {...(isStatic ? {} : { animateOnHover })}
  github: ({ size = 24, className, style }: IconProps) => (
      width={size}
      height={size}
const DEFAULT_PANEL_ICON: Record<PanelId | 'editor', string> = {
  editor: 'file-pen-line',
function panelIconComponent(panelId: PanelId | 'editor'): AnimatedIcon {
export const PANEL_ICONS: Record<PanelId | 'editor', AnimatedIcon> = Object.fromEntries(
  (Object.keys(DEFAULT_PANEL_ICON) as (PanelId | 'editor')[]).map((id) => [
    id,
    panelIconComponent(id),
  ]),
) as Record<PanelId | 'editor', AnimatedIcon>;
