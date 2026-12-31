/** Extracted from ../DocumentDesignBar.tsx (ratchet split): watermark and page-background design sections. Behavior preserved verbatim. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import type { DocumentDesign } from '@dockflow/lib/document-types';
import { HexColorPicker } from 'react-colorful';
import { FONT_FAMILIES } from '../../../functions/character-format';
import {
  BACKGROUND_PATTERNS,
  BACKGROUND_TEXTURES,
  WATERMARK_GALLERY,
} from '../../../functions/design';
import type { useDocumentDesignBar } from './use-document-design-bar';
import { readFileAsDataUrl } from './use-document-design-bar';

export function DocumentDesignWatermarkBackground(
  props: Pick<
    ReturnType<typeof useDocumentDesignBar>,
    | 't'
    | 'tab'
    | 'watermarkFileRef'
    | 'backgroundFileRef'
    | 'design'
    | 'patch'
    | 'selectClass'
    | 'labelClass'
  >,
) {
  const { t, tab, watermarkFileRef, backgroundFileRef, design, patch, selectClass, labelClass } =
    props;
  return (
    <>
      {tab === 'watermark' ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-1">
            {WATERMARK_GALLERY.map((entry) => (
              <Button
                key={entry.id}
                size="sm"
                variant={
                  design.watermark.kind === 'text' && design.watermark.text === entry.text
                    ? 'default'
                    : 'outline'
                }
                className="h-8 text-xs"
                onClick={() =>
                  patch({ watermark: { ...design.watermark, kind: 'text', text: entry.text } })
                }
              >
                {entry.name}
              </Button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() => patch({ watermark: { ...design.watermark, kind: 'none' } })}
            >
              {t('document.designWatermarkRemove', 'Remove watermark')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className={labelClass} htmlFor="design-watermark-text">
              {t('document.designWatermarkText', 'Text')}
              <Input
                id="design-watermark-text"
                className="h-8 w-40 text-sm"
                value={design.watermark.text}
                onChange={(event) =>
                  patch({
                    watermark: { ...design.watermark, kind: 'text', text: event.target.value },
                  })
                }
              />
            </label>
            <label className={labelClass}>
              {t('document.designWatermarkFont', 'Font')}
              <ChoiceSelect
                className={selectClass}
                value={design.watermark.fontFamily}
                onValueChange={(event) =>
                  patch({ watermark: { ...design.watermark, fontFamily: event } })
                }
              >
                {FONT_FAMILIES.map((family) => (
                  <option key={family.name} value={family.name}>
                    {family.name}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className={labelClass} htmlFor="design-number-2">
              {t('document.designWatermarkSize', 'Size pt')}
              <NumericInput
                id="design-number-2"
                value={design.watermark.sizePt}
                min={8}
                max={288}
                step={2}
                onChange={(value) => patch({ watermark: { ...design.watermark, sizePt: value } })}
                aria-label={t('document.designWatermarkSize', 'Size pt')}
                className="h-8 w-20"
              />
            </label>
            <label className={labelClass}>
              {t('document.designWatermarkLayout', 'Layout')}
              <ChoiceSelect
                className={selectClass}
                value={design.watermark.layout}
                onValueChange={(event) =>
                  patch({
                    watermark: {
                      ...design.watermark,
                      layout: event as 'diagonal' | 'horizontal',
                    },
                  })
                }
              >
                <option value="diagonal">{t('document.designDiagonal', 'Diagonal')}</option>
                <option value="horizontal">{t('document.designHorizontal', 'Horizontal')}</option>
              </ChoiceSelect>
            </label>
            <label className={labelClass} htmlFor="design-number-3">
              {t('document.designOpacity', 'Opacity')}
              <NumericInput
                id="design-number-3"
                value={Math.round(design.watermark.opacity * 100)}
                min={5}
                max={100}
                step={5}
                unit="%"
                onChange={(value) =>
                  patch({ watermark: { ...design.watermark, opacity: value / 100 } })
                }
                aria-label={t('document.designOpacity', 'Opacity')}
                className="h-8 w-20"
              />
            </label>
            <HexColorPicker
              color={design.watermark.colour}
              onChange={(value) => patch({ watermark: { ...design.watermark, colour: value } })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => watermarkFileRef.current?.click()}
            >
              {t('document.designWatermarkPicture', 'Picture watermark…')}
            </Button>
            <input
              ref={watermarkFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label={t('document.designWatermarkPicture', 'Picture watermark…')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  fireAndForget(
                    'read document watermark picture',
                    readFileAsDataUrl(file).then((picture) =>
                      patch({ watermark: { ...design.watermark, kind: 'picture', picture } }),
                    ),
                  );
                }
                event.target.value = '';
              }}
            />
            <label className={labelClass} htmlFor="design-number-4">
              {t('document.designWatermarkScale', 'Scale %')}
              <NumericInput
                id="design-number-4"
                value={Math.round(design.watermark.scale * 100)}
                min={10}
                max={100}
                step={5}
                unit="%"
                onChange={(value) =>
                  patch({ watermark: { ...design.watermark, scale: value / 100 } })
                }
                aria-label={t('document.designWatermarkScale', 'Scale %')}
                className="h-8 w-20"
              />
            </label>
            <label className={labelClass}>
              <Checkbox
                checked={design.watermark.washout}
                onCheckedChange={(event) =>
                  patch({ watermark: { ...design.watermark, washout: event } })
                }
              />
              {t('document.designWashout', 'Washout')}
            </label>
          </div>
        </div>
      ) : null}

      {tab === 'background' ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className={labelClass}>
              {t('document.designPageColour', 'Page colour')}
              <ChoiceSelect
                className={selectClass}
                value={design.pageBackground.kind}
                onValueChange={(event) =>
                  patch({
                    pageBackground: {
                      ...design.pageBackground,
                      kind: event as DocumentDesign['pageBackground']['kind'],
                    },
                  })
                }
              >
                {(['none', 'fill', 'gradient', 'texture', 'pattern', 'picture'] as const).map(
                  (kind) => (
                    <option key={kind} value={kind}>
                      {t(`document.designBackgroundKind.${kind}`, kind)}
                    </option>
                  ),
                )}
              </ChoiceSelect>
            </label>
            {(design.pageBackground.kind === 'pattern' ||
              design.pageBackground.kind === 'texture') && (
              <label className={labelClass}>
                {t('document.designPattern', 'Pattern')}
                <ChoiceSelect
                  className={selectClass}
                  value={design.pageBackground.pattern}
                  onValueChange={(event) =>
                    patch({
                      pageBackground: { ...design.pageBackground, pattern: event },
                    })
                  }
                >
                  {(design.pageBackground.kind === 'pattern'
                    ? BACKGROUND_PATTERNS
                    : BACKGROUND_TEXTURES
                  ).map((pattern) => (
                    <option key={pattern} value={pattern}>
                      {pattern}
                    </option>
                  ))}
                </ChoiceSelect>
              </label>
            )}
            {design.pageBackground.kind === 'gradient' && (
              <label className={labelClass} htmlFor="design-number-5">
                {t('document.designAngle', 'Angle°')}
                <NumericInput
                  id="design-number-5"
                  value={design.pageBackground.angle}
                  min={0}
                  max={360}
                  step={15}
                  onChange={(value) =>
                    patch({ pageBackground: { ...design.pageBackground, angle: value } })
                  }
                  aria-label={t('document.designAngle', 'Angle°')}
                  className="h-8 w-20"
                />
              </label>
            )}
            {design.pageBackground.kind === 'picture' && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => backgroundFileRef.current?.click()}
                >
                  {t('document.designBackgroundPicture', 'Picture…')}
                </Button>
                <input
                  ref={backgroundFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label={t('document.designBackgroundPicture', 'Picture…')}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      fireAndForget(
                        'read document page background picture',
                        readFileAsDataUrl(file).then((picture) =>
                          patch({ pageBackground: { ...design.pageBackground, picture } }),
                        ),
                      );
                    }
                    event.target.value = '';
                  }}
                />
              </>
            )}
            <label className={labelClass}>
              <Checkbox
                checked={design.printBackground}
                onCheckedChange={(event) => patch({ printBackground: event })}
              />
              {t('document.designPrintBackground', 'Show in print / export')}
            </label>
          </div>
          <div className="flex flex-wrap gap-4">
            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                {t('document.designColourA', 'Colour')}
              </div>
              <HexColorPicker
                color={design.pageBackground.colour}
                onChange={(value) =>
                  patch({ pageBackground: { ...design.pageBackground, colour: value } })
                }
              />
            </div>
            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                {t('document.designColourB', 'Second colour')}
              </div>
              <HexColorPicker
                color={design.pageBackground.colour2}
                onChange={(value) =>
                  patch({ pageBackground: { ...design.pageBackground, colour2: value } })
                }
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
