import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  SheetCustomProperty,
  SheetWorkbook,
  SheetWorkbookProperties,
} from '../../functions/sheet-model';
import type { SheetFileFinding } from '../../functions/sheet-workbook-file';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

const PROPERTY_FIELDS = [
  'title',
  'author',
  'lastModifiedBy',
  'tags',
  'category',
  'comments',
  'subject',
  'company',
  'manager',
  'status',
  'language',
] as const;

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  workbookId: number | null;
  runCheck: (
    kind: 'inspect' | 'accessibility' | 'compatibility',
    workbook: SheetWorkbook,
  ) => Promise<SheetFileFinding[]>;
  removePersonalInfo: (workbook: SheetWorkbook) => Promise<SheetWorkbook>;
  saveAs: (workbook: SheetWorkbook, name: string) => Promise<void>;
  setFinal: (final: boolean) => Promise<SheetWorkbook | null>;
}

/**
 * Workbook file / Backstage core for the Sheet sidebar (slice 6):
 * properties + custom properties editor, Mark as Final, Inspect /
 * Accessibility / Compatibility reports (server-run), Save As.
 */
export function SheetFileSection({
  snapshot,
  apply,
  workbookId,
  runCheck,
  removePersonalInfo,
  saveAs,
  setFinal,
}: Props) {
  const { t } = useTranslation();
  const [properties, setProperties] = useState<SheetWorkbookProperties>({});
  const [custom, setCustom] = useState<SheetCustomProperty[]>([]);
  const [isFinal, setIsFinal] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [findings, setFindings] = useState<SheetFileFinding[] | null>(null);
  const [saveAsName, setSaveAsName] = useState('');
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState<SheetCustomProperty['type']>('text');
  const [customValue, setCustomValue] = useState('');

  const refresh = () => {
    const workbook = snapshot();
    if (!workbook) return;
    setProperties(workbook.properties);
    setCustom(workbook.customProperties);
    setIsFinal(workbook.final);
    setSaveAsName(`${workbook.name} copy`);
    setLoaded(true);
  };

  const applyProperties = () => {
    const workbook = snapshot();
    if (!workbook) return;
    const cleaned = Object.fromEntries(
      Object.entries(properties).filter(([, v]) => v?.trim()),
    ) as SheetWorkbookProperties;
    apply({ ...workbook, properties: cleaned, customProperties: custom });
    toast.add({ type: 'success', title: t('sheet.file.propertiesApplied') });
  };

  const check = (kind: 'inspect' | 'accessibility' | 'compatibility') => {
    const workbook = snapshot();
    if (!workbook) return;
    void runCheck(kind, { ...workbook, properties, customProperties: custom })
      .then(setFindings)
      .catch((e: Error) => toast.add({ type: 'error', title: e.message }));
  };

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.file.title')}</p>
      <Button variant="outline" size="sm" type="button" className={btnCls} onClick={refresh}>
        {t('sheet.file.refresh')}
      </Button>
      {loaded && (
        <>
          {isFinal && (
            <p className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs">
              {t('sheet.file.finalNotice')}
            </p>
          )}
          {PROPERTY_FIELDS.map((field) => (
            <label key={field} className="flex flex-col gap-0.5 text-xs text-muted-foreground">
              {t(field === 'title' ? 'sheet.file.title2' : `sheet.file.${field}`)}
              <Input
                className={inputCls}
                value={properties[field] ?? ''}
                onChange={(e) => setProperties({ ...properties, [field]: e.target.value })}
              />
            </label>
          ))}
          <p className="px-1 pt-2 text-xs font-medium text-muted-foreground">
            {t('sheet.file.customProperties')}
          </p>
          {custom.map((prop, i) => (
            <div key={prop.name} className="flex items-center gap-1 text-xs">
              <span className="min-w-0 flex-1 truncate">
                {prop.name} ({prop.type}): {String(prop.value)}
              </span>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnCls}
                onClick={() => setCustom(custom.filter((_, j) => j !== i))}
              >
                {t('sheet.file.remove')}
              </Button>
            </div>
          ))}
          <Input
            className={inputCls}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={t('sheet.file.customName')}
            aria-label={t('sheet.file.customName')}
          />
          <div className="flex gap-1.5">
            <ChoiceSelect
              className={inputCls}
              value={customType}
              onValueChange={(e) => setCustomType(e as SheetCustomProperty['type'])}
              aria-label={t('sheet.file.customType')}
            >
              <option value="text">{t('sheet.file.typeText')}</option>
              <option value="number">{t('sheet.file.typeNumber')}</option>
              <option value="date">{t('sheet.file.typeDate')}</option>
              <option value="boolean">{t('sheet.file.typeBoolean')}</option>
            </ChoiceSelect>
            <Input
              className={inputCls}
              value={customValue}
              onChange={(e) => setCustomValue(e.target.value)}
              placeholder={t('sheet.file.customValue')}
              aria-label={t('sheet.file.customValue')}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => {
              if (!customName.trim()) return;
              setCustom([
                ...custom.filter((p) => p.name.toLowerCase() !== customName.trim().toLowerCase()),
                { name: customName.trim(), type: customType, value: customValue },
              ]);
              setCustomName('');
              setCustomValue('');
            }}
          >
            {t('sheet.file.addCustom')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={applyProperties}
          >
            {t('sheet.file.applyProperties')}
          </Button>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => check('inspect')}
            >
              {t('sheet.file.inspect')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => check('accessibility')}
            >
              {t('sheet.file.accessibility')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => check('compatibility')}
            >
              {t('sheet.file.compatibility')}
            </Button>
          </div>
          {findings !== null && (
            <div className="max-h-48 overflow-y-auto inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs">
              {findings.length === 0 ? (
                <p>{t('sheet.file.noFindings')}</p>
              ) : (
                findings.map((f) => (
                  <p key={`${f.kind}-${f.location ?? ''}-${f.message}`} className="py-0.5">
                    <span className="font-medium">{f.severity}</span> {f.message}
                    {f.location ? (
                      <span className="text-muted-foreground"> ({f.location})</span>
                    ) : null}
                  </p>
                ))
              )}
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => {
              const workbook = snapshot();
              if (!workbook) return;
              void removePersonalInfo({ ...workbook, properties, customProperties: custom })
                .then((cleaned) => {
                  apply(cleaned);
                  setProperties(cleaned.properties);
                  setCustom([]);
                  toast.add({ type: 'success', title: t('sheet.file.personalRemoved') });
                })
                .catch((e: Error) => toast.add({ type: 'error', title: e.message }));
            }}
          >
            {t('sheet.file.removePersonal')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            disabled={workbookId === null}
            onClick={() =>
              void setFinal(!isFinal)
                .then((workbook) => {
                  if (workbook) {
                    apply(workbook);
                    setIsFinal(workbook.final);
                  }
                })
                .catch((e: Error) => toast.add({ type: 'error', title: e.message }))
            }
          >
            {isFinal ? t('sheet.file.unmarkFinal') : t('sheet.file.markFinal')}
          </Button>
          <div className="flex gap-1.5">
            <Input
              className={inputCls}
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              aria-label={t('sheet.file.saveAs')}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={`${btnCls} shrink-0`}
              onClick={() => {
                const workbook = snapshot();
                if (!workbook || !saveAsName.trim()) return;
                void saveAs(
                  { ...workbook, properties, customProperties: custom },
                  saveAsName.trim(),
                ).catch((e: Error) => toast.add({ type: 'error', title: e.message }));
              }}
            >
              {t('sheet.file.saveAs')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
