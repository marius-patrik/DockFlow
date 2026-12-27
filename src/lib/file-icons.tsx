import { File, FileCode2, FileImage, FileJson2, FileText, Folder, FolderOpen } from 'lucide-react';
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
} from 'simple-icons';
import { cn } from '@/lib/utils';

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

export function simpleIconForFile(name: string): SimpleIcon | null {
  const lower = name.toLowerCase();
  if (byFilename[lower]) return byFilename[lower];
  const extension = lower.includes('.') ? lower.split('.').pop() : undefined;
  return (extension && byExtension[extension]) || null;
}

export function BrandIcon({ icon, className }: { icon: SimpleIcon; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn('size-4 shrink-0', className)}
      style={{ fill: `#${icon.hex}` }}
      aria-hidden="true"
    >
      <title>{icon.title}</title>
      <path d={icon.path} />
    </svg>
  );
}

const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'avif']);
const textExtensions = new Set(['txt', 'log', 'env', 'example', 'lock', 'gitignore']);

export function FileTypeIcon({ name, className }: { name: string; className?: string }) {
  const brand = simpleIconForFile(name);
  if (brand) return <BrandIcon icon={brand} className={className} />;
  const extension = name.toLowerCase().split('.').pop() ?? '';
  const Icon = imageExtensions.has(extension)
    ? FileImage
    : extension === 'json'
      ? FileJson2
      : textExtensions.has(extension)
        ? FileText
        : ['sh', 'bash', 'zsh'].includes(extension)
          ? FileCode2
          : File;
  return <Icon className={cn('size-4 shrink-0 text-muted-foreground', className)} />;
}

export function FolderTypeIcon({ open, className }: { open?: boolean; className?: string }) {
  const Icon = open ? FolderOpen : Folder;
  return <Icon className={cn('size-4 shrink-0 text-amber-400/80', className)} />;
}
