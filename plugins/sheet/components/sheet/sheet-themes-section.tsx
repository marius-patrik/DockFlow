import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { SHEET_FONTS } from '@/lib/sheet-format';
import type { SheetTheme, SheetThemeColorSlot, SheetWorkbook } from '@/lib/sheet-model';
import { THEME_COLOR_SLOTS } from '@/lib/sheet-themes';
import { themeInfo } from '@/lib/theme-info';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

type Result = Promise<{ workbook: SheetWorkbook }>;

interface Props {
  snapshot: () => SheetWorkbook | null;
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  applyTheme: (workbook: SheetWorkbook, themeId: string) => Result;
  setThemeColors: (
    workbook: SheetWorkbook,
    colors: Partial<Record<SheetThemeColorSlot, string>>,
  ) => Result;
  setThemeFonts: (
    workbook: SheetWorkbook,
    fonts: { majorFont?: string; minorFont?: string },
  ) => Result;
  setThemeEffects: (workbook: SheetWorkbook, effects: SheetTheme['effects']) => Result;
  saveCustomTheme: (workbook: SheetWorkbook, name: string) => Result;
  deleteCustomTheme: (workbook: SheetWorkbook, name: string) => Result;
  exportTheme: (workbook: SheetWorkbook) => Promise<{ fileName: string; dataBase64: string }>;
  importTheme: (workbook: SheetWorkbook, dataBase64: string) => Result;
}

/**
 * Page Layout > Themes for the Sheet sidebar (slice 17): gallery with
 * swatch previews, theme colours/fonts/effects pickers, saved custom
 * themes and .thmx export/import. All processing runs server-side;
 * the info read here only renders current state.
 */
export function SheetThemesSection(props: Props) {
  const { t } = useTranslation();
  const [refresh, setRefresh] = useState(0);
  const [pendingColors, setPendingColors] = useState<Partial<Record<SheetThemeColorSlot, string>>>(
    {},
  );
  const [customName, setCustomName] = useState('');
  const [customSubmitted, setCustomSubmitted] = useState(false);
  const customErrors = customSubmitted
    ? collectFormErrors([
        {
          fieldId: 'sheet-custom-theme-name',
          label: t('sheet.themes.customName'),
          message: customName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const fileRef = useRef<HTMLInputElement>(null);
  const info = useMemo(() => {
    void refresh;
    const wb = props.peek();
    return wb ? themeInfo(wb) : null;
  }, [props, refresh]);

  const run = (action: (wb: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet themes action',
      (async () => {
        try {
          const result = await action(wb);
          props.apply(result.workbook);
          setPendingColors({});
          setRefresh((n) => n + 1);
          toast.add({ type: 'success', title: t('sheet.themes.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const submitCustomTheme = () => {
    setCustomSubmitted(true);
    if (!customName.trim()) {
      focusFormField('sheet-custom-theme-name');
      return;
    }
    run(async (wb) => {
      const result = await props.saveCustomTheme(wb, customName.trim());
      setCustomName('');
      setCustomSubmitted(false);
      return result;
    });
  };

  if (!info) return null;
  const { theme } = info;
  const fonts = [...new Set([theme.majorFont, theme.minorFont, ...SHEET_FONTS])];

  const swatches = (entry: SheetTheme) => (
    <span className="flex shrink-0 overflow-hidden rounded-sm border">
      {(
        ['lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'] as const
      ).map((slot) => (
        <span key={slot} className="h-3 w-2" style={{ background: entry.colors[slot] }} />
      ))}
    </span>
  );

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.themes.title')}</p>
      <p className="px-1 text-xs text-muted-foreground">{info.summary}</p>

      <p className={headCls}>{t('sheet.themes.gallery')}</p>
      <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto px-1">
        {info.gallery.map((entry) => (
          <Button
            variant="secondary"
            size="sm"
            key={entry.name}
            type="button"
            aria-pressed={entry.name === theme.name}
            data-highlight-active={entry.name === theme.name || undefined}
            className={`flex items-center gap-2 rounded-md px-1.5 py-1 text-start text-xs hover:bg-accent ${
              entry.name === theme.name ? 'font-medium' : ''
            }`}
            onClick={() => run((wb) => props.applyTheme(wb, entry.name))}
          >
            {swatches(entry)}
            <span className="min-w-0 truncate">{entry.name}</span>
          </Button>
        ))}
      </div>

      <p className={headCls}>{t('sheet.themes.colors')}</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1 px-1">
        {THEME_COLOR_SLOTS.map((slot) => (
          <div key={slot} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs">{t(`sheet.themes.slot_${slot}`)}</span>
            <ColorPicker
              label={t(`sheet.themes.slot_${slot}`)}
              value={pendingColors[slot] ?? theme.colors[slot]}
              onChange={(value) =>
                setPendingColors((current) => ({ ...current, [slot]: value.slice(0, 7) }))
              }
            />
          </div>
        ))}
      </div>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        disabled={!Object.keys(pendingColors).length}
        onClick={() => run((wb) => props.setThemeColors(wb, pendingColors))}
      >
        {t('sheet.themes.applyColors')}
      </Button>

      <p className={headCls}>{t('sheet.themes.fonts')}</p>
      <label className="flex flex-col gap-0.5 px-1 text-xs">
        {t('sheet.themes.majorFont')}
        <select
          className={inputCls}
          value={theme.majorFont}
          onChange={(e) => run((wb) => props.setThemeFonts(wb, { majorFont: e.target.value }))}
        >
          {fonts.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-0.5 px-1 text-xs">
        {t('sheet.themes.minorFont')}
        <select
          className={inputCls}
          value={theme.minorFont}
          onChange={(e) => run((wb) => props.setThemeFonts(wb, { minorFont: e.target.value }))}
        >
          {fonts.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
      </label>

      <p className={headCls}>{t('sheet.themes.effects')}</p>
      <select
        aria-label={t('sheet.themes.effects')}
        className={inputCls}
        value={theme.effects}
        onChange={(e) =>
          run((wb) => props.setThemeEffects(wb, e.target.value as SheetTheme['effects']))
        }
      >
        {(['office', 'subtle', 'moderate', 'intense'] as const).map((effects) => (
          <option key={effects} value={effects}>
            {t(`sheet.themes.effects_${effects}`)}
          </option>
        ))}
      </select>

      <p className={headCls}>{t('sheet.themes.custom')}</p>
      <div className="px-1">
        <FormErrorSummary errors={customErrors} />
      </div>
      <div className="flex items-end gap-1 px-1">
        <div className="grid min-w-0 flex-1 gap-1">
          <label htmlFor="sheet-custom-theme-name" className="text-xs font-medium">
            {t('sheet.themes.customName')}
            <RequiredMark />
          </label>
          <input
            id="sheet-custom-theme-name"
            className={inputCls}
            value={customName}
            aria-required
            aria-invalid={customErrors.length > 0 || undefined}
            aria-describedby={customErrors.length > 0 ? 'sheet-custom-theme-name-error' : undefined}
            placeholder={t('sheet.themes.customName')}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitCustomTheme();
            }}
          />
          {customErrors[0] ? (
            <p id="sheet-custom-theme-name-error" className="text-xs text-destructive">
              {customErrors[0].message}
            </p>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={`${btnCls} shrink-0`}
          onClick={submitCustomTheme}
        >
          {t('sheet.themes.saveCustom')}
        </Button>
      </div>
      {info.customThemes.map((entry) => (
        <div key={entry.name} className="flex items-center gap-1 px-1">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-start text-xs hover:bg-accent"
            onClick={() => run((wb) => props.applyTheme(wb, entry.name))}
          >
            {swatches(entry)}
            <span className="min-w-0 truncate">{entry.name}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => run((wb) => props.deleteCustomTheme(wb, entry.name))}
          >
            {t('sheet.themes.deleteCustom')}
          </Button>
        </div>
      ))}
      <div className="flex gap-1 px-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => {
            const wb = props.snapshot();
            if (!wb) return;
            void props
              .exportTheme(wb)
              .then(({ fileName, dataBase64 }) => {
                const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
                const url = URL.createObjectURL(new Blob([bytes]));
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(url);
              })
              .catch((error: unknown) =>
                toast.add({
                  type: 'error',
                  title: error instanceof Error ? error.message : 'Failed',
                }),
              );
          }}
        >
          {t('sheet.themes.exportThmx')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => fileRef.current?.click()}
        >
          {t('sheet.themes.importThmx')}
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".thmx,.xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          fireAndForget(
            'import sheet theme file',
            file.arrayBuffer().then((buffer) => {
              const bytes = new Uint8Array(buffer);
              let binary = '';
              for (let i = 0; i < bytes.length; i += 0x8000)
                binary += String.fromCharCode(...bytes.subarray(i + 0x8000));
              run((wb) => props.importTheme(wb, btoa(binary)));
            }),
          );
        }}
      />
    </div>
  );
}
