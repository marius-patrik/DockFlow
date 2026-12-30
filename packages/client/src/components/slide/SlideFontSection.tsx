import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/numeric-input';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { changeCase } from '@/lib/change-case';
import { characterCss } from '@/lib/character-css';
import { clearFormatting } from '@/lib/clear-formatting';
import { isKnownFont } from '@/lib/is-known-font';
import { pushRecent } from '@/lib/push-recent';
import {
  CHAR_SPACING_PRESETS,
  type ChangeCaseMode,
  FONT_CATALOGUE,
  FONT_SIZES,
  HIGHLIGHT_COLOURS,
  STANDARD_COLOURS,
} from '@/lib/slide-font';
import type { SlideDeck, SlideShape } from '@/lib/slide-model';
import { stepFontSize } from '@/lib/step-font-size';
import { substituteFont } from '@/lib/substitute-font';
import { themeColours } from '@/lib/theme-colours';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const btnClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

function loadRecent(key: string): string[] {
  try {
    const raw = JSON.parse(readScopedMirror(key) ?? '[]');
    return Array.isArray(raw) ? raw.filter((v) => typeof v === 'string') : [];
  } catch (error) {
    ignoreCaughtError(
      'read recent slide fonts',
      error,
      'an unreadable recent-fonts list reads as empty',
    );
    return [];
  }
}

function saveRecent(key: string, list: string[]) {
  try {
    writeScopedMirror(key, JSON.stringify(list));
  } catch {
    // storage unavailable; recents are a convenience only
  }
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function Swatches({
  colours,
  value,
  onPick,
}: {
  colours: readonly { label: string; value: string }[] | readonly string[];
  value: string;
  onPick: (c: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {colours.map((c) => {
        const v = typeof c === 'string' ? c : c.value;
        const label = typeof c === 'string' ? c : c.label;
        return (
          <Tip key={`${label}-${v}`} content={label}>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={label}
              className={`h-5 w-5 rounded-sm border ${value === v ? 'ring-2 ring-[var(--ring)]' : ''}`}
              style={{ background: v }}
              onClick={() => onPick(v)}
            />
          </Tip>
        );
      })}
    </div>
  );
}

/** Home §2.3 Font section (slice 6): family/size pickers, character
 * flags, effects, spacing, case, colours, Font dialog, missing-font
 * warning. Content surface inside the inspector, not a toolbar. */
export function SlideFontSection({
  deck,
  selected,
  onShape,
}: {
  deck: SlideDeck;
  selected: SlideShape;
  onShape: (patch: Partial<SlideShape>) => void;
}) {
  const { t } = useTranslation();
  const [fontQuery, setFontQuery] = useState('');
  const [recentFonts, setRecentFonts] = useState<string[]>(() => loadRecent('slide.recentFonts'));
  const [recentColours, setRecentColours] = useState<string[]>(() =>
    loadRecent('slide.recentColours'),
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const fonts = useMemo(
    () => FONT_CATALOGUE.filter((f) => f.toLowerCase().includes(fontQuery.trim().toLowerCase())),
    [fontQuery],
  );
  const pickFont = (family: string) => {
    onShape({ fontFamily: family });
    const next = pushRecent(recentFonts, family);
    setRecentFonts(next);
    saveRecent('slide.recentFonts', next);
  };
  const pickColour = (color: string) => {
    onShape({ color });
    const next = pushRecent(recentColours, color);
    setRecentColours(next);
    saveRecent('slide.recentColours', next);
  };
  const eyedropper = async () => {
    const EyeDropperCtor = (
      window as unknown as {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }
    ).EyeDropper;
    if (!EyeDropperCtor) return;
    try {
      const result = await new EyeDropperCtor().open();
      pickColour(result.sRGBHex);
    } catch {
      // user cancelled the eyedropper
    }
  };
  const missing = !isKnownFont(selected.fontFamily);

  const characterControls = (
    <>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <Check label="Bold" checked={selected.bold} onChange={(v) => onShape({ bold: v })} />
        <Check label="Italic" checked={selected.italic} onChange={(v) => onShape({ italic: v })} />
        <Check
          label="Underline"
          checked={selected.underline}
          onChange={(v) => onShape({ underline: v })}
        />
        <Check
          label="Strikethrough"
          checked={selected.strike}
          onChange={(v) => onShape({ strike: v })}
        />
        <Check
          label="Superscript"
          checked={selected.baseline === 'super'}
          onChange={(v) => onShape({ baseline: v ? 'super' : 'none' })}
        />
        <Check
          label="Subscript"
          checked={selected.baseline === 'sub'}
          onChange={(v) => onShape({ baseline: v ? 'sub' : 'none' })}
        />
        <Check
          label="Equalize character height"
          checked={selected.equalizeHeight}
          onChange={(v) => onShape({ equalizeHeight: v })}
        />
        <Check
          label="Kerning"
          checked={selected.kerning}
          onChange={(v) => onShape({ kerning: v })}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Caps</span>
          <select
            className={inputClass}
            value={selected.caps}
            onChange={(e) => onShape({ caps: e.target.value as SlideShape['caps'] })}
          >
            <option value="none">None</option>
            <option value="small">Small caps</option>
            <option value="all">All caps</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Character spacing</span>
          <select
            className={inputClass}
            value={String(selected.charSpacingPt)}
            onChange={(e) => onShape({ charSpacingPt: Number(e.target.value) })}
          >
            {CHAR_SPACING_PRESETS.map((p) => (
              <option key={p.id} value={p.pt}>
                {p.label}
              </option>
            ))}
            {!CHAR_SPACING_PRESETS.some((p) => p.pt === selected.charSpacingPt) && (
              <option value={selected.charSpacingPt}>{selected.charSpacingPt} pt</option>
            )}
          </select>
        </label>
        <label htmlFor="slide-font-char-spacing" className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Spacing (pt, custom)</span>
          <NumericInput
            id="slide-font-char-spacing"
            aria-label="Character spacing pt"
            value={selected.charSpacingPt}
            step={0.25}
            min={-10}
            max={50}
            onChange={(v) => onShape({ charSpacingPt: v })}
          />
        </label>
        <label htmlFor="slide-font-baseline-offset" className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Baseline offset (%)</span>
          <NumericInput
            id="slide-font-baseline-offset"
            aria-label="Baseline offset percent"
            value={selected.baselineOffsetPct}
            step={5}
            min={-100}
            max={100}
            onChange={(v) => onShape({ baselineOffsetPct: v })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Ligatures</span>
          <select
            className={inputClass}
            value={selected.ligatures}
            onChange={(e) => onShape({ ligatures: e.target.value as SlideShape['ligatures'] })}
          >
            <option value="none">None</option>
            <option value="standard">Standard only</option>
            <option value="discretionary">Discretionary</option>
            <option value="historical">Historical</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Number form</span>
          <select
            className={inputClass}
            value={selected.numberForm}
            onChange={(e) => onShape({ numberForm: e.target.value as SlideShape['numberForm'] })}
          >
            <option value="default">Default</option>
            <option value="lining">Lining</option>
            <option value="oldstyle">Old-style</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Number spacing</span>
          <select
            className={inputClass}
            value={selected.numberSpacing}
            onChange={(e) =>
              onShape({ numberSpacing: e.target.value as SlideShape['numberSpacing'] })
            }
          >
            <option value="default">Default</option>
            <option value="proportional">Proportional</option>
            <option value="tabular">Tabular</option>
          </select>
        </label>
        <label htmlFor="slide-font-stylistic-set" className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Stylistic set (0 = none)</span>
          <NumericInput
            id="slide-font-stylistic-set"
            aria-label="Stylistic set"
            value={selected.stylisticSet}
            step={1}
            min={0}
            max={20}
            onChange={(v) => onShape({ stylisticSet: Math.round(v) })}
          />
        </label>
      </div>
      <span className="text-xs text-muted-foreground">Text effects</span>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <Check
          label="Shadow"
          checked={selected.textShadow}
          onChange={(v) => onShape({ textShadow: v })}
        />
        <Check
          label="Outline"
          checked={selected.textOutline}
          onChange={(v) => onShape({ textOutline: v })}
        />
        <Check
          label="Glow"
          checked={selected.textGlow}
          onChange={(v) => onShape({ textGlow: v })}
        />
        <Check
          label="Reflection"
          checked={selected.textReflection}
          onChange={(v) => onShape({ textReflection: v })}
        />
      </div>
      <label htmlFor="slide-font-rotation-3d" className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">3-D rotation (°)</span>
        <NumericInput
          id="slide-font-rotation-3d"
          aria-label="3-D rotation degrees"
          value={selected.textRotation3d}
          step={5}
          min={-180}
          max={180}
          onChange={(v) => onShape({ textRotation3d: v })}
        />
      </label>
    </>
  );

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h4 className="font-medium">{t('slide.font', 'Font')}</h4>
      {missing && (
        <p className="rounded-md border border-warning/50 px-2 py-1 text-xs">
          {t('slide.missingFont', 'Missing font')}: {selected.fontFamily} —{' '}
          {t('slide.substitutedWith', 'substituted with')} {substituteFont(selected.fontFamily)}
        </p>
      )}
      <input
        className={inputClass}
        placeholder={t('slide.searchFonts', 'Search fonts…')}
        aria-label={t('slide.searchFonts', 'Search fonts…')}
        value={fontQuery}
        onChange={(e) => setFontQuery(e.target.value)}
      />
      <div className="max-h-40 overflow-y-auto rounded-md border">
        {recentFonts.length > 0 && !fontQuery && (
          <>
            <p className="px-2 pt-1 text-caption text-muted-foreground">Recent</p>
            {recentFonts.map((f) => (
              <Button
                variant="row"
                size="sm"
                key={`recent-${f}`}
                type="button"
                className="block w-full px-2 py-0.5 text-start hover:bg-accent"
                style={{ fontFamily: f }}
                onClick={() => pickFont(f)}
              >
                {f}
              </Button>
            ))}
          </>
        )}
        {!fontQuery && (
          <>
            <p className="px-2 pt-1 text-caption text-muted-foreground">Theme fonts</p>
            {[deck.theme.headingFont, deck.theme.bodyFont]
              .filter((f, i, a) => a.indexOf(f) === i)
              .map((f) => (
                <Button
                  variant="row"
                  size="sm"
                  key={`theme-${f}`}
                  type="button"
                  className="block w-full px-2 py-0.5 text-start hover:bg-accent"
                  style={{ fontFamily: f }}
                  onClick={() => pickFont(f)}
                >
                  {f} ({f === deck.theme.headingFont ? 'Headings' : 'Body'})
                </Button>
              ))}
            <p className="px-2 pt-1 text-caption text-muted-foreground">All fonts</p>
          </>
        )}
        {fonts.map((f) => (
          <Button
            variant="secondary"
            size="default"
            key={f}
            type="button"
            aria-pressed={selected.fontFamily === f}
            data-highlight-active={selected.fontFamily === f || undefined}
            className={`block w-full px-2 py-0.5 text-start hover:bg-accent ${
              selected.fontFamily === f ? 'font-medium' : ''
            }`}
            style={{ fontFamily: f }}
            onClick={() => pickFont(f)}
          >
            {f}
          </Button>
        ))}
        {fonts.length === 0 && (
          <Button
            variant="row"
            size="sm"
            type="button"
            className="block w-full px-2 py-1 text-start hover:bg-accent"
            onClick={() => pickFont(fontQuery.trim())}
          >
            Use “{fontQuery.trim()}”
          </Button>
        )}
      </div>
      <div className="flex items-end gap-2">
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Size</span>
          <select
            className={inputClass}
            value={String(selected.fontSize)}
            onChange={(e) => onShape({ fontSize: Number(e.target.value) })}
          >
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            {!(FONT_SIZES as readonly number[]).includes(selected.fontSize) && (
              <option value={selected.fontSize}>{selected.fontSize}</option>
            )}
          </select>
        </label>
        <label htmlFor="slide-font-custom-size" className="flex flex-1 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Custom size</span>
          <NumericInput
            id="slide-font-custom-size"
            aria-label="Custom font size"
            value={selected.fontSize}
            step={1}
            min={6}
            max={200}
            onChange={(v) => onShape({ fontSize: v })}
          />
        </label>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnClass}
          aria-label="Increase font size"
          onClick={() => onShape({ fontSize: stepFontSize(selected.fontSize, 1) })}
        >
          A↑
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnClass}
          aria-label="Decrease font size"
          onClick={() => onShape({ fontSize: stepFontSize(selected.fontSize, -1) })}
        >
          A↓
        </Button>
      </div>
      {characterControls}
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Change case</span>
        <select
          className={inputClass}
          value=""
          onChange={(e) => {
            if (e.target.value)
              onShape({ text: changeCase(selected.text, e.target.value as ChangeCaseMode) });
          }}
        >
          <option value="">Change case…</option>
          <option value="sentence">Sentence case</option>
          <option value="lower">lowercase</option>
          <option value="upper">UPPERCASE</option>
          <option value="capitalize">Capitalize Each Word</option>
          <option value="toggle">tOGGLE cASE</option>
        </select>
      </label>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnClass}
        onClick={() => onShape(clearFormatting(selected, deck.theme))}
      >
        {t('slide.clearFormatting', 'Clear all formatting')}
      </Button>
      <span className="text-xs text-muted-foreground">Font colour — theme</span>
      <Swatches colours={themeColours(deck.theme)} value={selected.color} onPick={pickColour} />
      <span className="text-xs text-muted-foreground">Standard</span>
      <Swatches colours={STANDARD_COLOURS} value={selected.color} onPick={pickColour} />
      {recentColours.length > 0 && (
        <>
          <span className="text-xs text-muted-foreground">Recent</span>
          <Swatches colours={recentColours} value={selected.color} onPick={pickColour} />
        </>
      )}
      <div className="flex items-center gap-2">
        <ColorPicker value={selected.color} onChange={pickColour} />
        <Button variant="outline" size="sm" type="button" className={btnClass} onClick={eyedropper}>
          Eyedropper
        </Button>
      </div>
      <span className="text-xs text-muted-foreground">Highlight colour</span>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnClass}
          onClick={() => onShape({ highlight: 'transparent' })}
        >
          None
        </Button>
        <Swatches
          colours={HIGHLIGHT_COLOURS}
          value={selected.highlight}
          onPick={(c) => onShape({ highlight: c })}
        />
      </div>
      <ColorPicker
        value={selected.highlight === 'transparent' ? '#ffff00' : selected.highlight}
        onChange={(c) => onShape({ highlight: c })}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnClass}
        onClick={() => setDialogOpen(true)}
      >
        {t('slide.fontDialog', 'Font dialog…')}
      </Button>
      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Font"
        >
          <div className="flex max-h-[85vh] w-[min(34rem,92vw)] flex-col gap-3 overflow-y-auto rounded-lg border bg-background p-4">
            <h3 className="font-medium">Font</h3>
            <p className="text-sm">
              {selected.fontFamily} · {selected.fontSize} pt
            </p>
            {characterControls}
            <div className="rounded-md border p-3">
              <span
                style={{
                  ...(characterCss(selected) as React.CSSProperties),
                  fontSize: Math.min(selected.fontSize, 32),
                }}
              >
                {selected.text.split('\n')[0] || 'AaBbCc 0123'}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => setDialogOpen(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
