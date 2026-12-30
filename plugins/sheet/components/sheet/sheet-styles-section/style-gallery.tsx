import { Button } from '@dockflow/lib/components/ui/button';
import { useTranslation } from 'react-i18next';
import type { StyleGalleryProps } from './part-02';
import { previewStyle } from './preview-style';

/** Preview gallery: clicking a style selects it and applies it to the range. */
export function StyleGallery({ categories, cellStyles, styleName, onPick }: StyleGalleryProps) {
  const { t } = useTranslation();
  return (
    <>
      {cellStyles.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          {t('sheet.styles.empty', {
            defaultValue:
              'Refresh to load the style gallery. Click a style to apply it to the range.',
          })}
        </p>
      ) : null}
      {categories.map((category) => (
        <div key={category} className="flex flex-col gap-1">
          <p className="px-1 text-caption text-muted-foreground">{category}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1">
            {cellStyles
              .filter((style) => style.category === category)
              .map((style) => (
                <Button
                  variant="ghost"
                  size="sm"
                  key={style.name}
                  type="button"
                  className={`min-w-0 shrink truncate rounded-md border px-1.5 py-1 text-xs whitespace-normal hover:bg-accent ${
                    styleName === style.name ? 'ring-(length:--border-width) ring-ring' : ''
                  }`}
                  style={previewStyle(style)}
                  onClick={() => onPick(style)}
                >
                  {style.name}
                </Button>
              ))}
          </div>
        </div>
      ))}
    </>
  );
}
