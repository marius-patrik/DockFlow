import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { applyBackgroundFill } from '@dockflow/plugin-slide/functions/apply-background-fill';
import { applyColorVariant } from '@dockflow/plugin-slide/functions/apply-color-variant';
import { applyDesignIdea } from '@dockflow/plugin-slide/functions/apply-design-idea';
import { applyEffectVariant } from '@dockflow/plugin-slide/functions/apply-effect-variant';
import { applyFontVariant } from '@dockflow/plugin-slide/functions/apply-font-variant';
import { applyThemeScope } from '@dockflow/plugin-slide/functions/apply-theme-scope';
import { backgroundCss } from '@dockflow/plugin-slide/functions/background-css';
import { designIdeas } from '@dockflow/plugin-slide/functions/design-ideas';
import { resetSlideBackground } from '@dockflow/plugin-slide/functions/reset-slide-background';
import { resizeDeck } from '@dockflow/plugin-slide/functions/resize-deck';
import { saveCustomTheme } from '@dockflow/plugin-slide/functions/slide-save-custom-theme';
import { themeToXml } from '@dockflow/plugin-slide/functions/slide-theme-to-xml';
import { withThemeColors } from '@dockflow/plugin-slide/functions/with-theme-colors';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { backgroundStyleFill } from '../../functions/background-style-fill';
import {
  BACKGROUND_PATTERNS,
  BACKGROUND_STYLES,
  BACKGROUND_TEXTURES,
  COLOR_VARIANTS,
  DESIGN_THEMES,
  EFFECT_VARIANTS,
  FONT_VARIANTS,
  type ResizeMode,
  SLIDE_SIZE_PRESETS,
  THEME_COLOR_SLOTS,
} from '../../functions/slide-design';
import type {
  Slide,
  SlideBackgroundFill,
  SlideDeck,
  SlideShape,
} from '../../functions/slide-model';
import { themeColors } from '../../functions/theme-colors';
import { getSlideHost } from '../slide-host/get-slide-host';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideDesignSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selected: SlideShape | null;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onShape: (id: string, patch: Partial<SlideShape>) => void;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Design (slice 15, §5): themes, variants, size, background, ideas. */
export function SlideDesignSection(props: SlideDesignSectionProps) {
  const { t } = useTranslation();
  const trpc = getSlideHost().useSlideApi();
  const { deck, slide } = props;
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [customName, setCustomName] = useState('');
  const [resizeMode, setResizeMode] = useState<ResizeMode>('fit');
  const [customW, setCustomW] = useState(deck.widthIn);
  const [customH, setCustomH] = useState(deck.heightIn);
  const [ideaSeed, setIdeaSeed] = useState(0);
  const [status, setStatus] = useState('');
  const themeFileRef = useRef<HTMLInputElement>(null);
  const pictureRef = useRef<HTMLInputElement>(null);
  const importTheme = useMutation(trpc.presentations.importTheme.mutationOptions());
  const fill = slide.backgroundFill;
  const ideas = designIdeas(deck, props.slideIndex, ideaSeed);
  const scopeIds = scope === 'all' ? null : [slide.id];

  const setFill = (patch: Partial<SlideBackgroundFill>) =>
    props.onReplaceDeck(applyBackgroundFill(deck, { ...fill, ...patch }, [slide.id]));

  const browseTheme = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await readAsDataUrl(file);
    const result = await importTheme.mutateAsync({
      fileBase64: dataUrl.split(',')[1] ?? '',
      name: file.name.replace(/\.(thmx|potx|xml)$/i, ''),
    });
    props.onReplaceDeck(
      saveCustomTheme(applyThemeScope(deck, result.theme, scopeIds), result.theme.name),
    );
    setStatus(result.theme.name);
  };

  const downloadTheme = () => {
    const blob = new Blob([themeToXml(deck.theme)], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deck.theme.name || 'theme'}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.design', { defaultValue: 'Design' })}</h3>
      <ChoiceSelect
        className={inputClass}
        value={scope}
        aria-label={t('slide.designScope', { defaultValue: 'Apply theme to' })}
        onValueChange={(e) => setScope(e as 'all' | 'selected')}
      >
        <option value="all">{t('slide.designAllSlides', { defaultValue: 'All slides' })}</option>
        <option value="selected">
          {t('slide.designSelectedSlide', { defaultValue: 'Selected slide' })}
        </option>
      </ChoiceSelect>
      <div className="grid grid-cols-3 gap-1">
        {[
          ...new Map([...DESIGN_THEMES, ...deck.customThemes].map((t) => [t.name, t])).values(),
        ].map((theme) => (
          <Tip key={theme.name} content={theme.name}>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="overflow-hidden rounded border text-start"
              onClick={() => props.onReplaceDeck(applyThemeScope(deck, theme, scopeIds))}
            >
              <span
                className="block px-1.5 py-1"
                style={{ background: theme.background, color: theme.text }}
              >
                <span
                  className="block truncate text-caption font-bold"
                  style={{ fontFamily: theme.headingFont }}
                >
                  {theme.name}
                </span>
                <span className="block truncate text-mini" style={{ fontFamily: theme.bodyFont }}>
                  Aa
                </span>
                <span className="mt-0.5 block h-1 rounded" style={{ background: theme.accent }} />
              </span>
            </Button>
          </Tip>
        ))}
      </div>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => themeFileRef.current?.click()}
        >
          {t('slide.designBrowseTheme', { defaultValue: 'Browse themes…' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={downloadTheme}
        >
          {t('slide.designSaveThemeFile', { defaultValue: 'Save theme file' })}
        </Button>
      </div>
      <input
        ref={themeFileRef}
        type="file"
        accept=".thmx,.potx,.xml"
        className="hidden"
        onChange={(e) => void browseTheme(e.target.files?.[0])}
      />
      <div className="flex gap-1">
        <Input
          className={inputClass}
          placeholder={t('slide.designCustomThemeName', { defaultValue: 'Custom theme name' })}
          aria-label={t('slide.designCustomThemeName', { defaultValue: 'Custom theme name' })}
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(saveCustomTheme(deck, customName))}
        >
          {t('slide.designSaveTheme', { defaultValue: 'Save theme' })}
        </Button>
      </div>
      {status && <p className="text-xs text-muted-foreground">{status}</p>}

      <h4 className="mt-1 text-xs font-medium text-muted-foreground">
        {t('slide.designVariants', { defaultValue: 'Variants' })}
      </h4>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designColorVariant', { defaultValue: 'Colour variant' })}
        defaultValue=""
        onValueChange={(e) =>
          e &&
          props.onReplaceDeck(applyThemeScope(deck, applyColorVariant(deck.theme, e), scopeIds))
        }
      >
        <option value="">
          {t('slide.designColorVariant', { defaultValue: 'Colour variant' })}
        </option>
        {COLOR_VARIANTS.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </ChoiceSelect>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designFontVariant', { defaultValue: 'Font variant' })}
        defaultValue=""
        onValueChange={(e) =>
          e && props.onReplaceDeck(applyThemeScope(deck, applyFontVariant(deck.theme, e), scopeIds))
        }
      >
        <option value="">{t('slide.designFontVariant', { defaultValue: 'Font variant' })}</option>
        {FONT_VARIANTS.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label} ({v.script})
          </option>
        ))}
      </ChoiceSelect>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designEffectVariant', { defaultValue: 'Effect variant' })}
        value={deck.theme.effects}
        onValueChange={(e) =>
          props.onReplaceDeck({
            ...deck,
            theme: applyEffectVariant(deck.theme, e),
          })
        }
      >
        {EFFECT_VARIANTS.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label} — {v.detail}
          </option>
        ))}
      </ChoiceSelect>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designBackgroundStyle', { defaultValue: 'Background style' })}
        defaultValue=""
        onValueChange={(e) =>
          e &&
          props.onReplaceDeck({
            ...applyBackgroundFill(deck, backgroundStyleFill(deck.theme, e), scopeIds),
            theme: { ...deck.theme, backgroundStyle: e },
          })
        }
      >
        <option value="">
          {t('slide.designBackgroundStyle', { defaultValue: 'Background style' })}
        </option>
        {BACKGROUND_STYLES.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </ChoiceSelect>

      <h4 className="mt-1 text-xs font-medium text-muted-foreground">
        {t('slide.designCustomiseColors', { defaultValue: 'Customise theme colours' })}
      </h4>
      <div className="grid grid-cols-2 gap-1">
        {THEME_COLOR_SLOTS.map((slot, i) => (
          <div key={slot} className="flex flex-col gap-0.5 text-caption text-muted-foreground">
            {slot}
            <ColorPicker
              value={themeColors(deck.theme)[i] ?? '#000000'}
              onChange={(c) => {
                const colors = themeColors(deck.theme);
                colors[i] = c;
                props.onReplaceDeck(
                  applyThemeScope(deck, withThemeColors(deck.theme, colors), scopeIds),
                );
              }}
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <Input
          className={inputClass}
          aria-label={t('slide.designHeadingFont', { defaultValue: 'Heading font' })}
          value={deck.theme.headingFont}
          onChange={(e) =>
            props.onReplaceDeck(
              applyThemeScope(deck, { ...deck.theme, headingFont: e.target.value }, scopeIds),
            )
          }
        />
        <Input
          className={inputClass}
          aria-label={t('slide.designBodyFont', { defaultValue: 'Body font' })}
          value={deck.theme.bodyFont}
          onChange={(e) =>
            props.onReplaceDeck(
              applyThemeScope(deck, { ...deck.theme, bodyFont: e.target.value }, scopeIds),
            )
          }
        />
      </div>

      <h4 className="mt-1 text-xs font-medium text-muted-foreground">
        {t('slide.designSlideSize', { defaultValue: 'Slide size' })}
      </h4>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designResizeMode', { defaultValue: 'On resize' })}
        value={resizeMode}
        onValueChange={(e) => setResizeMode(e as ResizeMode)}
      >
        <option value="maximize">{t('slide.designMaximize', { defaultValue: 'Maximize' })}</option>
        <option value="fit">{t('slide.designFit', { defaultValue: 'Ensure fit' })}</option>
        <option value="none">{t('slide.designNoScale', { defaultValue: 'Do not scale' })}</option>
      </ChoiceSelect>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designSlideSize', { defaultValue: 'Slide size' })}
        value={
          SLIDE_SIZE_PRESETS.find((s) => s.widthIn === deck.widthIn && s.heightIn === deck.heightIn)
            ?.id ?? 'custom'
        }
        onValueChange={(e) => {
          const preset = SLIDE_SIZE_PRESETS.find((s) => s.id === e);
          if (preset)
            props.onReplaceDeck(resizeDeck(deck, preset.widthIn, preset.heightIn, resizeMode));
        }}
      >
        {SLIDE_SIZE_PRESETS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label} ({s.widthIn}×{s.heightIn} in)
          </option>
        ))}
        {!SLIDE_SIZE_PRESETS.some(
          (s) => s.widthIn === deck.widthIn && s.heightIn === deck.heightIn,
        ) && (
          <option value="custom">
            {deck.widthIn}×{deck.heightIn} in
          </option>
        )}
      </ChoiceSelect>
      <div className="flex items-center gap-1">
        <NumericInput
          className={inputClass}
          step={0.1}
          min={1}
          max={30}
          unit="in"
          aria-label={t('slide.designWidthIn', { defaultValue: 'Width (in)' })}
          value={customW}
          onChange={setCustomW}
        />
        <NumericInput
          className={inputClass}
          step={0.1}
          min={1}
          max={30}
          unit="in"
          aria-label={t('slide.designHeightIn', { defaultValue: 'Height (in)' })}
          value={customH}
          onChange={setCustomH}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(resizeDeck(deck, customW, customH, resizeMode))}
        >
          {t('slide.designApplySize', { defaultValue: 'Apply' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            props.onReplaceDeck(resizeDeck(deck, deck.heightIn, deck.widthIn, resizeMode))
          }
        >
          {t('slide.designOrientation', { defaultValue: 'Swap orientation' })}
        </Button>
      </div>

      <h4 className="mt-1 text-xs font-medium text-muted-foreground">
        {t('slide.designFormatBackground', { defaultValue: 'Format background' })}
      </h4>
      <div
        className="h-10 rounded border"
        style={backgroundCss(fill)}
        role="img"
        aria-label={t('slide.designBackgroundPreview', { defaultValue: 'Background preview' })}
      />
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.designFillKind', { defaultValue: 'Fill' })}
        value={fill.kind}
        onValueChange={(e) => setFill({ kind: e as SlideBackgroundFill['kind'] })}
      >
        {(['solid', 'gradient', 'picture', 'texture', 'pattern'] as const).map((kind) => (
          <option key={kind} value={kind}>
            {kind}
          </option>
        ))}
      </ChoiceSelect>
      <ColorPicker value={fill.color} onChange={(c) => setFill({ color: c })} />
      <label className="flex items-center gap-2 text-xs">
        {t('slide.designTransparency', { defaultValue: 'Transparency' })}
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={fill.transparency}
          onChange={(e) => setFill({ transparency: Number(e.target.value) })}
        />
        {Math.round(fill.transparency * 100)}%
      </label>
      {fill.kind === 'gradient' && (
        <>
          <div className="grid grid-cols-2 gap-1">
            <ColorPicker
              value={fill.gradientStops[0]?.color ?? fill.color}
              onChange={(c) =>
                setFill({
                  gradientStops: [
                    { color: c, position: 0 },
                    fill.gradientStops[1] ?? { color: '#ffffff', position: 1 },
                  ],
                })
              }
            />
            <ColorPicker
              value={fill.gradientStops[1]?.color ?? '#ffffff'}
              onChange={(c) =>
                setFill({
                  gradientStops: [
                    fill.gradientStops[0] ?? { color: fill.color, position: 0 },
                    { color: c, position: 1 },
                  ],
                })
              }
            />
          </div>
          <ChoiceSelect
            className={inputClass}
            value={fill.gradientType}
            aria-label={t('slide.designGradientType', { defaultValue: 'Gradient type' })}
            onValueChange={(e) =>
              setFill({ gradientType: e as SlideBackgroundFill['gradientType'] })
            }
          >
            <option value="linear">linear</option>
            <option value="radial">radial</option>
          </ChoiceSelect>
          <label className="flex items-center gap-2 text-xs">
            {t('slide.designGradientAngle', { defaultValue: 'Angle' })}
            <input
              type="range"
              min={0}
              max={360}
              step={5}
              value={fill.gradientAngle}
              onChange={(e) => setFill({ gradientAngle: Number(e.target.value) })}
            />
            {fill.gradientAngle}°
          </label>
        </>
      )}
      {fill.kind === 'picture' && (
        <>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => pictureRef.current?.click()}
          >
            {t('slide.designBackgroundPicture', { defaultValue: 'Background picture…' })}
          </Button>
          <input
            ref={pictureRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readAsDataUrl(file).then((url) => setFill({ pictureDataUrl: url }));
            }}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={fill.tile} onCheckedChange={(e) => setFill({ tile: e })} />
            {t('slide.designTilePicture', { defaultValue: 'Tile picture' })}
          </label>
          <ChoiceSelect
            className={inputClass}
            value={fill.alignment}
            aria-label={t('slide.designAlignment', { defaultValue: 'Alignment' })}
            onValueChange={(e) => setFill({ alignment: e as SlideBackgroundFill['alignment'] })}
          >
            {[
              'top-left',
              'top',
              'top-right',
              'left',
              'center',
              'right',
              'bottom-left',
              'bottom',
              'bottom-right',
            ].map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </ChoiceSelect>
        </>
      )}
      {fill.kind === 'texture' && (
        <ChoiceSelect
          className={inputClass}
          value={fill.texture}
          aria-label={t('slide.designTexture', { defaultValue: 'Texture' })}
          onValueChange={(e) => setFill({ texture: e })}
        >
          {BACKGROUND_TEXTURES.map((texture) => (
            <option key={texture} value={texture}>
              {texture}
            </option>
          ))}
        </ChoiceSelect>
      )}
      {fill.kind === 'pattern' && (
        <>
          <ChoiceSelect
            className={inputClass}
            value={fill.pattern}
            aria-label={t('slide.designPattern', { defaultValue: 'Pattern' })}
            onValueChange={(e) => setFill({ pattern: e })}
          >
            {BACKGROUND_PATTERNS.map((pattern) => (
              <option key={pattern} value={pattern}>
                {pattern}
              </option>
            ))}
          </ChoiceSelect>
          <div className="grid grid-cols-2 gap-1">
            <ColorPicker
              value={fill.patternForeground}
              onChange={(c) => setFill({ patternForeground: c })}
            />
            <ColorPicker
              value={fill.patternBackground}
              onChange={(c) => setFill({ patternBackground: c })}
            />
          </div>
        </>
      )}
      {(fill.kind === 'picture' || fill.kind === 'texture' || fill.kind === 'pattern') && (
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              ['tileScalePct', 'Scale %'],
              ['offsetXPct', 'Offset X %'],
              ['offsetYPct', 'Offset Y %'],
            ] as const
          ).map(([key, label]) => (
            <NumericInput
              key={key}
              className={inputClass}
              step={1}
              unit="%"
              aria-label={label}
              value={fill[key]}
              onChange={(value) => setFill({ [key]: value })}
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(applyBackgroundFill(deck, fill, null))}
        >
          {t('slide.designApplyBackgroundAll', { defaultValue: 'Apply to all slides' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(resetSlideBackground(deck, slide.id))}
        >
          {t('slide.designResetBackground', { defaultValue: 'Reset to theme' })}
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={slide.hideBackgroundGraphics}
          onCheckedChange={(e) => props.onSlide({ hideBackgroundGraphics: e })}
        />
        {t('slide.designHideBackgroundGraphics', { defaultValue: 'Hide background graphics' })}
      </label>
      {props.selected && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={props.selected.backgroundGraphic}
            onCheckedChange={(e) =>
              props.selected && props.onShape(props.selected.id, { backgroundGraphic: e })
            }
          />
          {t('slide.designIsBackgroundGraphic', {
            defaultValue: 'Selected shape is a background graphic',
          })}
        </label>
      )}

      <h4 className="mt-1 text-xs font-medium text-muted-foreground">
        {t('slide.designIdeas', { defaultValue: 'Design ideas' })}
      </h4>
      {ideas.slice(0, 5).map((idea) => (
        <div
          key={idea.id}
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          <p className="text-sm font-medium">{idea.title}</p>
          <p className="text-xs text-muted-foreground">{idea.detail}</p>
          <div className="mt-1 flex gap-1">
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => props.onReplaceDeck(applyDesignIdea(deck, props.slideIndex, idea))}
            >
              {t('slide.designApplyIdea', { defaultValue: 'Apply' })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() =>
                props.onReplaceDeck({
                  ...deck,
                  designIdeasDismissed: [...deck.designIdeasDismissed, idea.id].slice(-100),
                })
              }
            >
              {t('slide.designDismissIdea', { defaultValue: 'Dismiss' })}
            </Button>
          </div>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => setIdeaSeed((seed) => seed + 1)}
      >
        {t('slide.designRefreshIdeas', { defaultValue: 'Refresh ideas' })}
      </Button>
    </section>
  );
}
