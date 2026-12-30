import { BRAND_ICONS } from '@dockflow/plugin-explorer/components/file-icons';
import { cn } from 'cn';
import { Folder, FolderOpen } from 'lucide-react';
import { CustomSvgIcon } from '@/components/CustomSvgIcon';
import { resolveFolderIconMapping } from '@/lib/icon-pack/resolve-folder-icon-mapping';
import { useIconTheme } from '@/lib/use-icon-theme';
import { BrandIcon } from './brand-icon';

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
  const mapping = resolveFolderIconMapping(theme.fileMappings, name, open);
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
