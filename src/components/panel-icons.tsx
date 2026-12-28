import { cn } from 'cn';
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
  LayoutDashboard,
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
import { type IconProps, lazyAnimatedIcon } from '@/components/AnimatedIcon';
import { CustomSvgIcon } from '@/components/CustomSvgIcon';
import { ImagePanelIcon } from '@/components/ImagePanelIcon';
import { siGithub } from '@/lib/brand-icons';
import { codiconName, loadCodiconsCss } from '@/lib/icon-pack/codicon-name';
import { iconSizeTokenClass } from '@/lib/icon-size-token';
import { type IconTheme, uiIconColorStyle, useIconTheme } from '@/lib/icon-theme';
import type { PanelId } from '@/lib/layout';

/**
 * Panel icons honour the icon theme (ui-icons.json layer): pack
 * (animated/static/codicons), per-panel mapping overrides, custom uploaded SVGs,
 * colour mode/tint, size and stroke. Consumers keep using PANEL_ICONS[id]
 * as a component; resolution happens inside.
 */
export type AnimatedIcon = ComponentType<IconProps>;

// lucide-react dropped brand glyphs; static GitHub uses Simple Icons.
function GithubStatic({ size, className, style }: IconProps) {
  return (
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
  );
}

const ANIMATED: Record<string, AnimatedIcon> = {
  box: lazyAnimatedIcon('Box', Box, 'Box'),
  compass: lazyAnimatedIcon('Compass', Compass, 'Compass'),
  database: lazyAnimatedIcon('Database', Database, 'Database'),
  'file-pen-line': lazyAnimatedIcon('FilePenLine', FilePenLine, 'FilePenLine'),
  'file-text': lazyAnimatedIcon('FileText', FileText, 'FileText'),
  'folder-tree': lazyAnimatedIcon('FolderTree', FolderTree, 'FolderTree'),
  'git-branch': lazyAnimatedIcon('GitBranch', GitBranch, 'GitBranch'),
  github: lazyAnimatedIcon('Github', GithubStatic, 'Github'),
  key: lazyAnimatedIcon('Key', KeyRound, 'Key'),
  'message-square': lazyAnimatedIcon('MessageSquare', MessageSquare, 'MessageSquare'),
  settings: lazyAnimatedIcon('Settings', Settings, 'Settings'),
  'layout-dashboard': lazyAnimatedIcon('LayoutDashboard', LayoutDashboard, 'LayoutDashboard'),
  terminal: lazyAnimatedIcon('Terminal', Terminal, 'Terminal'),
  workflow: lazyAnimatedIcon('Workflow', Workflow, 'Workflow'),
  presentation: lazyAnimatedIcon('Workflow', Presentation, 'Presentation'),
  table: lazyAnimatedIcon('Workflow', Table2, 'Table'),
  image: ImagePanelIcon,
  'pen-tool': lazyAnimatedIcon('PenTool', PenTool, 'PenTool'),
  'circuit-board': lazyAnimatedIcon('Workflow', CircuitBoard, 'CircuitBoard'),
  music: lazyAnimatedIcon('Workflow', Music2, 'Music'),
  clapperboard: lazyAnimatedIcon('Workflow', Clapperboard, 'Clapperboard'),
  'circle-alert': lazyAnimatedIcon('CircleAlert', CircleAlert, 'CircleAlert'),
};

const STATIC: Record<string, ComponentType<IconProps>> = {
  box: Box,
  compass: Compass,
  database: Database,
  'file-pen-line': FilePenLine,
  'file-text': FileText,
  'folder-tree': FolderTree,
  'git-branch': GitBranch,
  github: GithubStatic,
  key: KeyRound,
  'message-square': MessageSquare,
  settings: Settings,
  'layout-dashboard': LayoutDashboard,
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
  agent: 'message-square',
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
  layout: 'layout-dashboard',
  appearance: 'pen-tool',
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
    if (theme.uiPack === 'codicons') {
      loadCodiconsCss();
      return (
        <i
          aria-hidden="true"
          className={cn(`codicon codicon-${codiconName(iconName)}`, props.className)}
          style={{ fontSize: size, lineHeight: 1, ...colorStyle, ...props.style }}
        />
      );
    }
    const isStatic = theme.uiPack === 'static';
    // Never render undefined: an icon name missing from the active pack
    // (e.g. a mapping override) falls back through the other pack to a
    // plain glyph instead of crashing the shell render.
    const Icon =
      (isStatic
        ? (STATIC[iconName] ?? STATIC[DEFAULT_PANEL_ICON[panelId]])
        : (ANIMATED[iconName] ?? ANIMATED[DEFAULT_PANEL_ICON[panelId]])) ??
      STATIC[iconName] ??
      CircleAlert;
    // `animateOnHover` is an AnimatedIcon-wrapper prop: the static
    // lucide-react glyphs spread unknown props onto the <svg>, which
    // React rejects in the console. Only the animated pack receives it.
    const { animateOnHover, ...iconProps } = props;
    const sizedByClass =
      props.className !== undefined && /(?:^|[\s:])(?:size-|[hw]-)/.test(props.className);
    return (
      <Icon
        {...iconProps}
        {...(isStatic ? {} : { animateOnHover })}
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
