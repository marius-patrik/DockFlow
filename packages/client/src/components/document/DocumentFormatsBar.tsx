import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { checkCompatibility } from '@/lib/document/check-compatibility';
import {
  DOCUMENT_FORMATS,
  FILE_FORMATS_STATUS,
  IMAGE_DPI_TARGETS,
} from '@/lib/document/file-formats';
import { formatById } from '@/lib/document/format-by-id';
import { scanDocumentFeatures } from '@/lib/document/scan-document-features';

/**
 * Formats bar (§22): every Word format with honest read/write status, and
 * the compatibility checker run against the features actually present in
 * this document — what the chosen target preserves, flattens or drops,
 * with a fidelity score, before any save happens.
 */
export function DocumentFormatsBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const [targetId, setTargetId] = useState('docx');
  const features = useMemo(() => scanDocumentFeatures(editor.getJSON()), [editor]);
  const report = useMemo(() => checkCompatibility(targetId, features), [targetId, features]);
  const target = formatById(targetId);

  return (
    <div className="flex max-h-96 flex-col gap-2 overflow-y-auto border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.formats', 'File formats')}</span>
        <label className="flex items-center gap-1 text-xs">
          {t('document.formatsSaveAs', 'Save as')}
          <select
            aria-label={t('document.formatsSaveAs', 'Save as')}
            value={targetId}
            onChange={(event) => setTargetId(event.target.value)}
            className="h-7 rounded border border-border bg-transparent text-xs"
          >
            {DOCUMENT_FORMATS.map((format) => (
              <option key={format.id} value={format.id} disabled={format.write === 'none'}>
                {format.label}
                {format.write === 'none' ? ` — ${t('document.formatsGap', 'documented gap')}` : ''}
              </option>
            ))}
          </select>
        </label>
        <span className="text-xs text-muted-foreground">
          {t('document.formatsFidelity', 'Fidelity')}: {report.fidelityScore}%
        </span>
        {report.requiresConfirmation ? (
          <span className="text-xs font-medium text-destructive">
            {t('document.formatsLossWarning', 'Content will be lost — confirmation required')}
          </span>
        ) : null}
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('document.formatsClose', 'Close file formats')}
          className="ms-auto cursor-pointer"
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      {features.length ? (
        <p className="text-xs text-muted-foreground">
          {t('document.formatsPresent', 'In this document')}:{' '}
          {features.map((feature) => t(`document.formatsFeature.${feature}`, feature)).join(', ')}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('document.formatsEmpty', 'No fidelity-sensitive features in this document yet')}
        </p>
      )}

      {report.issues.length ? (
        <ul className="flex flex-col gap-0.5">
          {report.issues.map((issue) => (
            <li
              key={issue.feature}
              className={`text-xs ${issue.severity === 'loss' ? 'text-destructive' : 'text-muted-foreground'}`}
            >
              {t(`document.formatsFeature.${issue.feature}`, issue.feature)} —{' '}
              {t(`document.formatsOutcome.${issue.outcome}`, issue.outcome)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('document.formatsNoIssues', 'Everything present survives this format')}
        </p>
      )}

      {target?.note ? <p className="text-xs text-muted-foreground">{target.note}</p> : null}
      <p className="text-xs text-muted-foreground">
        {t('document.formatsImageDpi', 'Image compression targets (ppi)')}:{' '}
        {IMAGE_DPI_TARGETS.join(' · ')}
      </p>
      <p className="text-xs text-muted-foreground">{FILE_FORMATS_STATUS}</p>

      <table className="w-full text-start text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-0.5 pe-2 font-medium">{t('document.formats', 'File formats')}</th>
            <th className="py-0.5 pe-2 font-medium">{t('document.formatsRead', 'Read')}</th>
            <th className="py-0.5 pe-2 font-medium">{t('document.formatsWrite', 'Write')}</th>
            <th className="py-0.5 font-medium">{t('document.formatsEngine', 'Engine')}</th>
          </tr>
        </thead>
        <tbody>
          {DOCUMENT_FORMATS.map((format) => (
            <tr key={format.id} className="border-t border-border/50">
              <td className="py-0.5 pe-2">{format.label}</td>
              <td className="py-0.5 pe-2">
                {t(`document.formatsSupport.${format.read}`, format.read)}
              </td>
              <td className="py-0.5 pe-2">
                {t(`document.formatsSupport.${format.write}`, format.write)}
              </td>
              <td className="py-0.5">{format.engine}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
