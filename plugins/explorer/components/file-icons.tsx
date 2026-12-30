import {
  type SimpleIcon,
  siBiome,
  siBun,
  siCss,
  siDocker,
  siDrizzle,
  siGit,
  siHtml5,
  siJavascript,
  siJson,
  siMarkdown,
  siNodedotjs,
  siNpm,
  siPnpm,
  siPostgresql,
  siPrettier,
  siPython,
  siReact,
  siRust,
  siTailwindcss,
  siTauri,
  siToml,
  siTypescript,
  siVite,
  siYaml,
  siYarn,
} from '@/lib/brand-icons';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { monacoLanguageForPath } from '@/lib/github-code';
import { iconVariantPrefix } from '@/lib/icon-pack/icon-variant-prefix';
import { legibleIconColour } from '@/lib/icon-pack/legible-icon-colour';
import { resolveFileIconMapping } from '@/lib/icon-pack/resolve-file-icon-mapping';
import { resolveFolderIconMapping } from '@/lib/icon-pack/resolve-folder-icon-mapping';
import { setiColor } from '@/lib/icon-pack/seti-color';
import { setiSvg } from '@/lib/icon-pack/seti-svg';
import { iconSizeTokenClass } from '@/lib/icon-size-token';
import { sanitizeSvg, useIconTheme } from '@/lib/icon-theme';
} from '@dockflow/lib/brand-icons';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { CustomSvgIcon } from '@dockflow/lib/components/CustomSvgIcon';
import { legibleIconColour } from '@dockflow/lib/icon-pack/legible-icon-colour';
import { resolveFileIconMapping } from '@dockflow/lib/icon-pack/resolve-file-icon-mapping';
import { resolveFolderIconMapping } from '@dockflow/lib/icon-pack/resolve-folder-icon-mapping';
import { setiColor } from '@dockflow/lib/icon-pack/seti-color';
import { setiSvg } from '@dockflow/lib/icon-pack/seti-svg';
import { iconSizeTokenClass } from '@dockflow/lib/icon-size-token';
import { sanitizeSvg, useIconTheme } from '@dockflow/lib/icon-theme';
import { cn } from 'cn';
import { File, FileCode2, FileImage, FileJson2, FileText, Folder, FolderOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getExplorerHost } from './explorer-host/get-explorer-host';

const byExtension: Record<string, SimpleIcon> = {
  ts: siTypescript,
  mts: siTypescript,
  cts: siTypescript,
  tsx: siReact,
  js: siJavascript,
  mjs: siJavascript,
  cjs: siJavascript,
  jsx: siReact,
  json: siJson,
  jsonc: siJson,
  md: siMarkdown,
  mdx: siMarkdown,
  css: siCss,
  html: siHtml5,
  htm: siHtml5,
  rs: siRust,
  py: siPython,
  toml: siToml,
  yaml: siYaml,
  yml: siYaml,
  sql: siPostgresql,
};

const byFilename: Record<string, SimpleIcon> = {
  dockerfile: siDocker,
  'docker-compose.yml': siDocker,
  'docker-compose.yaml': siDocker,
  '.gitignore': siGit,
  '.gitattributes': siGit,
  'package.json': siNpm,
  'package-lock.json': siNpm,
  'pnpm-lock.yaml': siPnpm,
  'yarn.lock': siYarn,
  'bun.lock': siBun,
  'bun.lockb': siBun,
  'bunfig.toml': siBun,
  'biome.json': siBiome,
  'biome.jsonc': siBiome,
  '.prettierrc': siPrettier,
  'prettier.config.js': siPrettier,
  'drizzle.config.ts': siDrizzle,
  'tauri.conf.json': siTauri,
  'vite.config.ts': siVite,
  'vite.config.js': siVite,
  '.nvmrc': siNodedotjs,
  'tailwind.config.ts': siTailwindcss,
  'tailwind.config.js': siTailwindcss,
};

export const BRAND_ICONS: Record<string, SimpleIcon> = {
  biome: siBiome,
  bun: siBun,
  css: siCss,
  docker: siDocker,
  drizzle: siDrizzle,
  git: siGit,
  html5: siHtml5,
  javascript: siJavascript,
  json: siJson,
  markdown: siMarkdown,
  nodedotjs: siNodedotjs,
  npm: siNpm,
  pnpm: siPnpm,
  postgresql: siPostgresql,
  prettier: siPrettier,
  python: siPython,
  react: siReact,
  rust: siRust,
  tailwindcss: siTailwindcss,
  tauri: siTauri,
  toml: siToml,
  typescript: siTypescript,
  vite: siVite,
  yaml: siYaml,
  yarn: siYarn,
};

export function simpleIconForFile(name: string): SimpleIcon | null {
  const lower = name.toLowerCase();
  if (byFilename[lower]) return byFilename[lower];
  const extension = lower.includes('.') ? lower.split('.').pop() : undefined;
  return (extension && byExtension[extension]) || null;
}

export function BrandIcon({
  icon,
  className,
  color,
  size,
}: {
  icon: SimpleIcon;
  className?: string | undefined;
  color?: string | undefined;
  size?: number | undefined;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      data-icon=""
      className={cn(
        'shrink-0',
        !/(?:^|[\s:])(?:size-|[hw]-)/.test(className ?? '') && iconSizeTokenClass(size),
        className,
      )}
      style={{ fill: color ?? legibleIconColour(icon.hex) }}
      aria-hidden="true"
    >
      <title>{icon.title}</title>
      <path d={icon.path} />
    </svg>
  );
}

type SetiIcon = { svg: string; color: string };
let setiModule: Promise<typeof import('seti-icons')> | undefined;

/** Lazy Seti pack: null until loaded (generic glyph shows meanwhile). */
function useSetiIcon(name: string | null): SetiIcon | null {
  const [icon, setIcon] = useState<SetiIcon | null>(null);
  useEffect(() => {
    if (!name) {
      setIcon(null);
      return;
    }
    let live = true;
    setiModule ??= import('seti-icons');
    fireAndForget(
      'load file icon theme',
      setiModule.then((mod) => {
        if (!live) return;
        const found = mod.getIcon(name);
        setIcon(
          found?.svg
            ? { svg: sanitizeSvg(setiSvg(found.svg)), color: setiColor(found.color) }
            : null,
        );
      }),
    );
    return () => {
      live = false;
    };
  }, [name]);
  return name ? icon : null;
}

const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'avif']);
const textExtensions = new Set(['txt', 'log', 'env', 'example', 'lock', 'gitignore']);

export function FileTypeIcon({
  name,
  className,
}: {
  name: string;
  className?: string | undefined;
}) {
  const theme = useIconTheme();
  const seti = useSetiIcon(theme.filePack === 'seti' ? name : null);
  const lower = name.toLowerCase();
  const extension = lower.includes('.') ? (lower.split('.').pop() ?? '') : '';
  const mapping = resolveFileIconMapping(theme.fileMappings, name, {
    languageId: getExplorerHost().monacoLanguageForPath(name),
    variant: theme.variant,
    includeGeneric: false,
  });
  const mappingColor =
    mapping?.color ??
    (theme.fileColorMode === 'tint'
      ? theme.fileTint
      : theme.fileColorMode === 'monochrome'
        ? 'currentColor'
        : undefined);
  if (mapping?.icon.startsWith('custom:')) {
    const custom = theme.customIcons.find((entry) => entry.id === mapping.icon.slice(7));
    if (custom) {
      return (
        <CustomSvgIcon
          svg={custom.svg}
          size={theme.size}
          className={className}
          color={mappingColor}
        />
      );
    }
  }
  if (mapping?.icon.startsWith('brand:')) {
    const brand = BRAND_ICONS[mapping.icon.slice(6)];
    if (brand) {
      return (
        <BrandIcon icon={brand} className={className} color={mappingColor} size={theme.size} />
      );
    }
  }
  if (seti) {
    return (
      <CustomSvgIcon
        svg={seti.svg}
        size={theme.size}
        className={className}
        color={mappingColor ?? seti.color}
      />
    );
  }
  const brand = theme.filePack === 'brand' ? simpleIconForFile(name) : null;
  if (brand) {
    return <BrandIcon icon={brand} className={className} color={mappingColor} size={theme.size} />;
  }
  // Generic `file` mapping (VS Code file themes) is the fallback for
  // types nothing more specific claimed.
  const generic =
    theme.fileMappings[`${iconVariantPrefix(theme.variant)}file`] ?? theme.fileMappings.file;
  if (generic?.icon.startsWith('custom:')) {
    const custom = theme.customIcons.find((entry) => entry.id === generic.icon.slice(7));
    if (custom) {
      return (
        <CustomSvgIcon
          svg={custom.svg}
          size={theme.size}
          className={className}
          color={generic.color ?? mappingColor}
        />
      );
    }
  }
  if (generic?.icon.startsWith('brand:')) {
    const genericBrand = BRAND_ICONS[generic.icon.slice(6)];
    if (genericBrand) {
      return (
        <BrandIcon
          icon={genericBrand}
          className={className}
          color={generic.color ?? mappingColor}
          size={theme.size}
        />
      );
    }
  }
  const Icon = imageExtensions.has(extension)
    ? FileImage
    : extension === 'json'
      ? FileJson2
      : textExtensions.has(extension)
        ? FileText
        : ['sh', 'bash', 'zsh'].includes(extension)
          ? FileCode2
          : File;
  return (
    <Icon
      className={cn('size-4 shrink-0 text-muted-foreground', className)}
      size={theme.size}
      strokeWidth={theme.strokeWidth}
      style={mappingColor ? { color: mappingColor } : undefined}
    />
  );
}

export function FolderTypeIcon({
  name,
  open,
  className,
}: {
  name?: string | undefined;
  open?: boolean | undefined;
  className?: string | undefined;
}) {
  const theme = useIconTheme();
  const mapping = resolveFolderIconMapping(theme.fileMappings, name, open, theme.variant);
  if (mapping?.icon.startsWith('custom:')) {
    const custom = theme.customIcons.find((entry) => entry.id === mapping.icon.slice(7));
    if (custom) {
      return (
        <CustomSvgIcon
          svg={custom.svg}
          size={theme.size}
          className={className}
          color={mapping.color}
        />
      );
    }
  }
  if (mapping?.icon.startsWith('brand:')) {
    const brand = BRAND_ICONS[mapping.icon.slice(6)];
    if (brand) {
      return (
        <BrandIcon icon={brand} className={className} color={mapping.color} size={theme.size} />
      );
    }
  }
  const Icon = open ? FolderOpen : Folder;
  const color =
    mapping?.color ??
    (theme.fileColorMode === 'tint'
      ? theme.fileTint
      : theme.fileColorMode === 'monochrome'
        ? undefined
        : undefined);
  return (
    <Icon
      className={cn('size-4 shrink-0', color ? '' : 'text-[var(--warning)]', className)}
      size={theme.size}
      strokeWidth={theme.strokeWidth}
      style={color ? { color } : undefined}
    />
  );
}
