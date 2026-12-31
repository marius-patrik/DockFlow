import {
  BRAND_ICONS,
  imageExtensions,
  type SetiIcon,
  textExtensions,
} from '@dockflow/plugin-explorer/components/file-icons';
import { cn } from 'cn';
import { File, FileCode2, FileImage, FileJson2, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CustomSvgIcon } from '@/components/CustomSvgIcon';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { resolveFileIconMapping } from '@/lib/icon-pack/resolve-file-icon-mapping';
import { setiColor } from '@/lib/icon-pack/seti-color';
import { setiSvg } from '@/lib/icon-pack/seti-svg';
import { sanitizeSvg } from '@/lib/icon-theme';
import { monacoLanguageForPath } from '@/lib/monaco-language-for-path';
import { useIconTheme } from '@/lib/use-icon-theme';
import { BrandIcon } from './brand-icon';
import { simpleIconForFile } from './simple-icon-for-file';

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
    languageId: monacoLanguageForPath(name),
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
    (theme.variant ? theme.fileMappings[`${theme.variant}:file`] : undefined) ??
    theme.fileMappings.file;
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
