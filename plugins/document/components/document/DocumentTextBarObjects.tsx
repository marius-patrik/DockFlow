/** Extracted from DocumentTextBar (ratchet split); behaviour unchanged. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import type { Editor } from '@tiptap/react';
import { useState } from 'react';
import {
  applyWordArtStyle,
  convertEmbeddedObject,
  DATE_TIME_FORMATS,
  type DocumentTextObject,
  dateTimeFieldToken,
  defaultEmbeddedObject,
  defaultSignatureLine,
  defaultWordArt,
  type dropCapAttrs,
  formatDateTime,
  normalizeTextObject,
  OBJECT_TYPES,
  signSignatureLine,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_FILL_KINDS,
  WORDART_GALLERY,
  WORDART_TRANSFORMS,
} from '../../functions/insert-text';
import type { DocumentTextTab } from './DocumentTextBar';

interface DocumentTextBarObjectsProps {
  editor: Editor;
  t: import('i18next').TFunction<'translation', undefined>;
  tab: DocumentTextTab;
  wordArtText: string;
  setWordArtText: import('react').Dispatch<import('react').SetStateAction<string>>;
  dateFormat: string;
  setDateFormat: import('react').Dispatch<import('react').SetStateAction<string>>;
  dateLocale: string;
  setDateLocale: import('react').Dispatch<import('react').SetStateAction<string>>;
  dateUpdate: boolean;
  setDateUpdate: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  objectType: string;
  setObjectType: import('react').Dispatch<import('react').SetStateAction<string>>;
  signName: string;
  setSignName: import('react').Dispatch<import('react').SetStateAction<string>>;
  object: DocumentTextObject | null;
  insertObject: (next: DocumentTextObject) => void;
  patch: (partial: Partial<DocumentTextObject>) => void;
  numberField: (
    id: string,
    label: string,
    value: number,
    step: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => import('react').JSX.Element;
  selectField: (
    id: string,
    label: string,
    value: string,
    options: readonly string[],
    onChange: (value: string) => void,
  ) => import('react').JSX.Element;
  colourField: (
    field: 'fill' | 'gradientTo' | 'outline' | 'textColour',
    label: string,
  ) => import('react').JSX.Element | null;
  checkField: (
    label: string,
    checked: boolean,
    onChange: (value: boolean) => void,
  ) => import('react').JSX.Element;
  thumb: (
    next: DocumentTextObject,
    label: string,
    onClick: () => void,
  ) => import('react').JSX.Element;
  dropCap: import('../../functions/insert-text/part-02').DropCap;
  applyDropCap: (next: Parameters<typeof dropCapAttrs>[0]) => void;
}

export function DocumentTextBarObjects({
  editor,
  t,
  tab,
  wordArtText,
  setWordArtText,
  dateFormat,
  setDateFormat,
  dateLocale,
  setDateLocale,
  dateUpdate,
  setDateUpdate,
  objectType,
  setObjectType,
  signName,
  setSignName,
  object,
  insertObject,
  patch,
  numberField,
  selectField,
  colourField,
  checkField,
  thumb,
  dropCap,
  applyDropCap,
}: DocumentTextBarObjectsProps) {
  const [signSubmitted, setSignSubmitted] = useState(false);
  const signLabel = t('document.signName', 'Type name to sign');
  const signErrors = signSubmitted
    ? validateRequiredText(
        [{ fieldId: 'document-sign-name', label: signLabel, value: signName }],
        t('formFieldRequired'),
      )
    : [];
  const signError = signErrors[0]?.message;
  const submitSign = () => {
    if (object?.kind !== 'signature') return;
    setSignSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'document-sign-name', label: signLabel, value: signName }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setSignSubmitted(false);
    editor
      .chain()
      .focus()
      .updateAttributes('documentTextBox', {
        object: signSignatureLine(object, signName),
      })
      .run();
  };
  return (
    <>
      {tab === 'wordart' ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={t('document.wordArtText', 'WordArt text')}
              className="h-7 w-44 text-xs"
              value={object?.kind === 'wordart' ? object.text : wordArtText}
              onChange={(event) => {
                setWordArtText(event.target.value);
                if (object?.kind === 'wordart') patch({ text: event.target.value });
              }}
            />
            {WORDART_GALLERY.map((style) =>
              thumb(
                applyWordArtStyle(defaultWordArt(wordArtText || 'WordArt'), style.id),
                style.label,
                () => {
                  if (object?.kind === 'wordart') {
                    editor
                      .chain()
                      .focus()
                      .updateAttributes('documentTextBox', {
                        object: applyWordArtStyle(object, style.id),
                      })
                      .run();
                  } else {
                    insertObject(
                      applyWordArtStyle(defaultWordArt(wordArtText || 'WordArt'), style.id),
                    );
                  }
                },
              ),
            )}
          </div>
          {object?.kind === 'wordart' ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {selectField(
                'document-wordart-transform',
                t('document.wordArtTransform', 'Transform'),
                object.transform,
                WORDART_TRANSFORMS,
                (v) => patch({ transform: v as DocumentTextObject['transform'] }),
              )}
              {selectField(
                'document-wordart-fill',
                t('document.shapeFill', 'Fill'),
                object.fillKind,
                TEXT_BOX_FILL_KINDS,
                (v) => patch({ fillKind: v as DocumentTextObject['fillKind'] }),
              )}
              {colourField('fill', t('document.shapeFillColour', 'Fill colour'))}
              {colourField('gradientTo', t('document.shapeGradientTo', 'Gradient to'))}
              {colourField('outline', t('document.shapeOutline', 'Outline'))}
              {numberField(
                'document-wordart-outline-width',
                t('document.shapeOutlineWidth', 'Outline pt'),
                object.outlineWidthPt,
                0.25,
                0,
                12,
                (v) => patch({ outlineWidthPt: v }),
              )}
              {selectField(
                'document-wordart-effect',
                t('document.shapeEffect', 'Effect'),
                object.effect,
                TEXT_BOX_EFFECTS,
                (v) => patch({ effect: v as DocumentTextObject['effect'] }),
              )}
              {numberField(
                'document-wordart-size',
                t('document.textFontSize', 'Font pt'),
                object.fontSizePt,
                2,
                6,
                96,
                (v) => patch({ fontSizePt: v }),
              )}
              {numberField(
                'document-wordart-spacing',
                t('document.letterSpacing', 'Letter spacing pt'),
                object.letterSpacingPt,
                0.5,
                -2,
                20,
                (v) => patch({ letterSpacingPt: v }),
              )}
              {numberField(
                'document-wordart-width',
                t('document.pictureWidth', 'Width (cm)'),
                object.widthCm,
                0.5,
                0.5,
                40,
                (v) => patch({ widthCm: v }),
              )}
              {numberField(
                'document-wordart-height',
                t('document.pictureHeight', 'Height (cm)'),
                object.heightCm,
                0.5,
                0.3,
                40,
                (v) => patch({ heightCm: v }),
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => editor.chain().focus().deleteSelection().run()}
              >
                {t('document.deleteSelection', 'Delete selection')}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                'document.wordArtHint',
                'Pick a style to insert WordArt, or select WordArt to transform it.',
              )}
            </p>
          )}
        </div>
      ) : null}

      {tab === 'dropcap' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {(['none', 'dropped', 'in-margin'] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant={(dropCap.mode ?? 'none') === mode ? 'default' : 'ghost'}
              className="h-7 text-xs"
              onClick={() => applyDropCap(mode === 'none' ? null : { ...dropCap, mode })}
            >
              {t(`document.textOption.${mode}`, mode)}
            </Button>
          ))}
          {numberField(
            'document-dropcap-lines',
            t('document.dropCapLines', 'Lines to drop'),
            dropCap.lines,
            1,
            1,
            10,
            (v) => applyDropCap({ ...dropCap, mode: dropCap.mode ?? 'dropped', lines: v }),
          )}
          {numberField(
            'document-dropcap-distance',
            t('document.dropCapDistance', 'Distance (cm)'),
            dropCap.distanceCm,
            0.05,
            0,
            2,
            (v) => applyDropCap({ ...dropCap, mode: dropCap.mode ?? 'dropped', distanceCm: v }),
          )}
          <Input
            aria-label={t('document.dropCapFont', 'Drop cap font')}
            placeholder={t('document.dropCapFont', 'Drop cap font')}
            className="h-7 w-36 text-xs"
            value={dropCap.fontFamily}
            onChange={(event) =>
              applyDropCap({
                ...dropCap,
                mode: dropCap.mode ?? 'dropped',
                fontFamily: event.target.value,
              })
            }
          />
          <span className="text-xs text-muted-foreground">
            {t('document.dropCapHint', 'Applies to the current paragraph.')}
          </span>
        </div>
      ) : null}

      {tab === 'signature' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {object?.kind === 'signature' ? (
            <>
              <Input
                aria-label={t('document.signerName', 'Signer name')}
                placeholder={t('document.signerName', 'Signer name')}
                className="h-7 w-40 text-xs"
                value={object.signerName}
                onChange={(e) => patch({ signerName: e.target.value })}
              />
              <Input
                aria-label={t('document.signerTitle', 'Signer title')}
                placeholder={t('document.signerTitle', 'Signer title')}
                className="h-7 w-40 text-xs"
                value={object.signerTitle}
                onChange={(e) => patch({ signerTitle: e.target.value })}
              />
              <Input
                aria-label={t('document.signerEmail', 'Signer email')}
                placeholder={t('document.signerEmail', 'Signer email')}
                className="h-7 w-44 text-xs"
                value={object.signerEmail}
                onChange={(e) => patch({ signerEmail: e.target.value })}
              />
              <Input
                aria-label={t('document.signatureInstructions', 'Instructions')}
                placeholder={t('document.signatureInstructions', 'Instructions')}
                className="h-7 w-52 text-xs"
                value={object.instructions}
                onChange={(e) => patch({ instructions: e.target.value })}
              />
              {checkField(t('document.showDate', 'Show date'), object.showDate, (v) =>
                patch({ showDate: v }),
              )}
              {checkField(
                t('document.allowComments', 'Allow comments'),
                object.allowComments,
                (v) => patch({ allowComments: v }),
              )}
              <span className="flex items-center gap-1.5">
                <label
                  htmlFor="document-sign-name"
                  className="text-xs whitespace-nowrap text-muted-foreground"
                >
                  {signLabel}
                  <RequiredMark />
                </label>
                <Input
                  id="document-sign-name"
                  aria-required
                  aria-invalid={signError ? true : undefined}
                  aria-describedby={signError ? 'document-sign-name-error' : undefined}
                  placeholder={signLabel}
                  className="h-7 w-44 text-xs"
                  value={signName}
                  onChange={(e) => setSignName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitSign();
                  }}
                />
              </span>
              <Button size="sm" className="h-7 text-xs" onClick={submitSign}>
                {t('document.sign', 'Sign')}
              </Button>
              {signError ? (
                <span className="grid w-full gap-1">
                  <FormErrorSummary errors={signErrors} />
                  <span id="document-sign-name-error" className="text-xs text-destructive">
                    {signError}
                  </span>
                </span>
              ) : null}
              {object.signedAt ? (
                <span className="text-xs text-muted-foreground">
                  {t('document.signedOn', 'Signed {{date}}', {
                    date: object.signedAt.slice(0, 10),
                  })}
                </span>
              ) : null}
            </>
          ) : (
            <Button
              size="sm"
              className="h-7 text-xs"
              onClick={() => insertObject(defaultSignatureLine())}
            >
              {t('document.insertSignatureLine', 'Insert signature line')}
            </Button>
          )}
        </div>
      ) : null}

      {tab === 'datetime' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <label
            htmlFor="document-datetime-format"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.dateTimeFormat', 'Format')}
            <ChoiceSelect
              id="document-datetime-format"
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={dateFormat}
              onValueChange={(event) => setDateFormat(event)}
            >
              {DATE_TIME_FORMATS.map((format) => (
                <option key={format.id} value={format.id}>
                  {formatDateTime(new Date(), format.id, dateLocale)}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <label
            htmlFor="document-datetime-language"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.dateTimeLanguage', 'Language')}
            <ChoiceSelect
              id="document-datetime-language"
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={dateLocale}
              onValueChange={(event) => setDateLocale(event)}
            >
              <option value="en-GB">English</option>
              <option value="cs-CZ">Čeština</option>
              <option value="sk-SK">Slovenčina</option>
            </ChoiceSelect>
          </label>
          {checkField(
            t('document.updateAutomatically', 'Update automatically'),
            dateUpdate,
            setDateUpdate,
          )}
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent(
                  dateUpdate
                    ? dateTimeFieldToken(dateFormat)
                    : formatDateTime(new Date(), dateFormat, dateLocale),
                )
                .run()
            }
          >
            {t('document.insertDateTime', 'Insert date & time')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
          >
            {t('document.horizontalRule', 'Horizontal rule')}
          </Button>
        </div>
      ) : null}

      {tab === 'object' ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label
              htmlFor="document-object-type"
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              {t('document.objectType', 'Object type')}
              <ChoiceSelect
                id="document-object-type"
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={object?.kind === 'object' ? object.objectType : objectType}
                onValueChange={(event) => {
                  setObjectType(event);
                  if (object?.kind === 'object') {
                    editor
                      .chain()
                      .focus()
                      .updateAttributes('documentTextBox', {
                        object: convertEmbeddedObject(object, event),
                      })
                      .run();
                  }
                }}
              >
                {OBJECT_TYPES.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {t(`document.textOption.${entry.id}`, entry.label)}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <Button
              size="sm"
              className="h-7 text-xs"
              onClick={() => insertObject(defaultEmbeddedObject(objectType))}
            >
              {t('document.objectCreateNew', 'Create new')}
            </Button>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              {t('document.objectFromFile', 'From file')}
              <input
                type="file"
                className="w-44 text-xs"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  fireAndForget(
                    'read embedded document object file',
                    file
                      .slice(0, 50_000)
                      .text()
                      .then((content) =>
                        insertObject(
                          normalizeTextObject({
                            ...defaultEmbeddedObject(objectType),
                            fileName: file.name,
                            content,
                          }),
                        ),
                      ),
                  );
                }}
              />
            </label>
            {object?.kind === 'object' ? (
              <>
                {checkField(
                  t('document.displayAsIcon', 'Display as icon'),
                  object.displayAsIcon,
                  (v) => patch({ displayAsIcon: v }),
                )}
                {checkField(t('document.linkToFile', 'Link to file'), object.linkToFile, (v) =>
                  patch({ linkToFile: v }),
                )}
                <span className="text-xs text-muted-foreground">
                  {object.fileName || t('document.embeddedObject', 'Embedded object')}
                </span>
              </>
            ) : null}
          </div>
          {object?.kind === 'object' ? (
            <Textarea
              aria-label={t('document.objectContent', 'Object content (edit in place)')}
              placeholder={t('document.objectContent', 'Object content (edit in place)')}
              className="h-20 w-full max-w-xl rounded-md border border-border bg-transparent px-2 py-1 font-mono text-xs"
              value={object.content}
              onChange={(event) => patch({ content: event.target.value })}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                'document.objectHint',
                'Create a new embedded object or insert one from a file; select it to edit in place or convert its type.',
              )}
            </p>
          )}
        </div>
      ) : null}
    </>
  );
}
