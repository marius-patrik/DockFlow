import { ImagePanelIcon } from '@dockflow/plugin-image/components/ImagePanelIcon';
import { cn } from 'cn';
import {
  Box,
  CircleAlert,
  CircuitBoard,
  Clapperboard,
  Code2,
  Compass,
  Database,
  FilePenLine,
  FileText,
  FolderGit2,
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
import type { IconProps } from '@/components/AnimatedIcon';
import { CustomSvgIcon } from '@/components/CustomSvgIcon';
import { siGithub } from '@/lib/brand-icons';
import { codiconName } from '@/lib/icon-pack/codicon-name';
import { loadCodiconsCss } from '@/lib/icon-pack/load-codicons-css';
import { type IconTheme, uiIconColorStyle, useIconTheme } from '@/lib/icon-theme';
import type { PanelId } from '@/lib/layout';
import { opticalIconStrokeWidth } from '@/lib/optical-icon-stroke';
import { iconSizeTokenClass } from '../lib/icon-size-token-class';
import { lazyAnimatedIcon } from './lazy-animated-icon';

/**
 * Panel icons honour the icon theme (ui-icons.json layer): pack
 * (animated/static/codicons), per-panel mapping overrides, custom uploaded SVGs,
 * colour mode/tint, size and stroke. Consumers keep using PANEL_ICONS[id]
 * as a component; resolution happens inside.
 *
 * This registry is also the canonical home of the general repository
 * glyph: `folder-git` (lucide FolderGit2). The repository panel
 * default and the sidebar Repository view point here (RepoIcon
 * renders the same glyph across the plugin boundary),
 * so pack/mapping/colour/`--icon-size` adjustability governs them
 * uniformly. The `github` brand glyph stays registered for
 * specifically-GitHub surfaces (GitHub rows, accounts, connect) and
 * for users who map a panel to it explicitly.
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

// One glyph per icon name: the animated lookup name is the icon's own
// name, never another icon's. Names with no lucide-animated equivalent
// (presentation, table, circuit-board, music, clapperboard, ...) are
// absent from the animated set, so lazyAnimatedIcon keeps their own
// static glyph instead of borrowing a neighbour's animated one.
const ANIMATED: Record<string, AnimatedIcon> = {
  box: lazyAnimatedIcon('Box', Box, 'Box'),
  compass: lazyAnimatedIcon('Compass', Compass, 'Compass'),
  database: lazyAnimatedIcon('Database', Database, 'Database'),
  'file-pen-line': lazyAnimatedIcon('FilePenLine', FilePenLine, 'FilePenLine'),
  'file-text': lazyAnimatedIcon('FileText', FileText, 'FileText'),
  'folder-tree': lazyAnimatedIcon('FolderTree', FolderTree, 'FolderTree'),
  // lucide-animated has no FolderGit glyph: the static form renders in
  // every pack (lazyAnimatedIcon falls back when the name is absent).
  'folder-git': lazyAnimatedIcon('FolderGit2', FolderGit2, 'FolderGit'),
  'git-branch': lazyAnimatedIcon('GitBranch', GitBranch, 'GitBranch'),
  github: lazyAnimatedIcon('Github', GithubStatic, 'Github'),
  key: lazyAnimatedIcon('Key', KeyRound, 'Key'),
  'message-square': lazyAnimatedIcon('MessageSquare', MessageSquare, 'MessageSquare'),
  settings: lazyAnimatedIcon('Settings', Settings, 'Settings'),
  'layout-dashboard': lazyAnimatedIcon('LayoutDashboard', LayoutDashboard, 'LayoutDashboard'),
  terminal: lazyAnimatedIcon('Terminal', Terminal, 'Terminal'),
  workflow: lazyAnimatedIcon('Workflow', Workflow, 'Workflow'),
  presentation: lazyAnimatedIcon('Presentation', Presentation, 'Presentation'),
  table: lazyAnimatedIcon('Table', Table2, 'Table'),
  image: ImagePanelIcon,
  'pen-tool': lazyAnimatedIcon('PenTool', PenTool, 'PenTool'),
  'circuit-board': lazyAnimatedIcon('CircuitBoard', CircuitBoard, 'CircuitBoard'),
  music: lazyAnimatedIcon('Music', Music2, 'Music'),
  clapperboard: lazyAnimatedIcon('Clapperboard', Clapperboard, 'Clapperboard'),
  'circle-alert': lazyAnimatedIcon('CircleAlert', CircleAlert, 'CircleAlert'),
  code: lazyAnimatedIcon('Code2', Code2, 'Code2'),
};

const STATIC: Record<string, ComponentType<IconProps>> = {
  box: Box,
  compass: Compass,
  database: Database,
  'file-pen-line': FilePenLine,
  'file-text': FileText,
  'folder-tree': FolderTree,
  'folder-git': FolderGit2,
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
  code: Code2,
};

export const PANEL_ICON_NAMES = Object.keys(ANIMATED);

export const DEFAULT_PANEL_ICON: Record<PanelId, string> = {
  files: 'folder-tree',
  git: 'git-branch',
  github: 'folder-git',
  flow: 'workflow',
  data: 'database',
  agent: 'message-square',
  browser: 'compass',
  keychain: 'key',
  document: 'file-text',
  code: 'code',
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

function PanelIconWithTheme({ panelId, ...props }: IconProps & { panelId: PanelId }) {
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
  // Animated pack optical-adjusts inside AnimatedIcon; the static
  // glyph gets the same factor here so packs match (UX §14). An
  // unresolvable width omits the prop entirely (exactOptionalPropertyTypes).
  const effectiveStrokeWidth = isStatic
    ? opticalIconStrokeWidth({
        strokeWidth: props.strokeWidth ?? theme.strokeWidth,
        size,
        className: props.className,
      })
    : (props.strokeWidth ?? theme.strokeWidth);
  return (
    <Icon
      {...iconProps}
      {...(!isStatic && animateOnHover !== undefined ? { animateOnHover } : {})}
      size={size}
      className={cn(!sizedByClass && iconSizeTokenClass(size), props.className)}
      {...(effectiveStrokeWidth !== undefined ? { strokeWidth: effectiveStrokeWidth } : {})}
      style={{ ...colorStyle, ...props.style }}
    />
  );
}

// One explicit top-level wrapper per panel id; each is a stable
// component type for the lifetime of the module.
function FilesPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="files" {...props} />;
}
function GitPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="git" {...props} />;
}
function GithubPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="github" {...props} />;
}
function FlowPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="flow" {...props} />;
}
function DataPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="data" {...props} />;
}
function AgentPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="agent" {...props} />;
}
function BrowserPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="browser" {...props} />;
}
function KeychainPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="keychain" {...props} />;
}
function DocumentPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="document" {...props} />;
}
function CodePanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="code" {...props} />;
}
function IllustratorPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="illustrator" {...props} />;
}
function SlidePanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="slide" {...props} />;
}
function SheetPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="sheet" {...props} />;
}
function ImagePanelIconWrapper(props: IconProps) {
  return <PanelIconWithTheme panelId="image" {...props} />;
}
function TerminalPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="terminal" {...props} />;
}
function ProblemsPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="problems" {...props} />;
}
function RemotePanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="remote" {...props} />;
}
function BlenderPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="blender" {...props} />;
}
function KicadPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="kicad" {...props} />;
}
function CadPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="cad" {...props} />;
}
function MusicPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="music" {...props} />;
}
function VideoPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="video" {...props} />;
}
function SettingsPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="settings" {...props} />;
}
function LayoutPanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="layout" {...props} />;
}
function AppearancePanelIcon(props: IconProps) {
  return <PanelIconWithTheme panelId="appearance" {...props} />;
}

export const PANEL_ICONS: Record<PanelId, AnimatedIcon> = {
  files: FilesPanelIcon,
  git: GitPanelIcon,
  github: GithubPanelIcon,
  flow: FlowPanelIcon,
  data: DataPanelIcon,
  agent: AgentPanelIcon,
  browser: BrowserPanelIcon,
  keychain: KeychainPanelIcon,
  document: DocumentPanelIcon,
  code: CodePanelIcon,
  illustrator: IllustratorPanelIcon,
  slide: SlidePanelIcon,
  sheet: SheetPanelIcon,
  image: ImagePanelIconWrapper,
  terminal: TerminalPanelIcon,
  problems: ProblemsPanelIcon,
  remote: RemotePanelIcon,
  blender: BlenderPanelIcon,
  kicad: KicadPanelIcon,
  cad: CadPanelIcon,
  music: MusicPanelIcon,
  video: VideoPanelIcon,
  settings: SettingsPanelIcon,
  layout: LayoutPanelIcon,
  appearance: AppearancePanelIcon,
};
