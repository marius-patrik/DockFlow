/** Extracted from DocumentPanel (ratchet split); behaviour unchanged. */

import {
  HoverAnimatedIcon,
  toolbarAnimatedIcon,
} from '@dockflow/plugin-document/components/pdf/animated-icon';
import { bytesToBase64 } from '@dockflow/plugin-document/functions/pdf';
import { FileTextIcon, FolderOpenIcon, LinkIcon, UploadIcon } from 'lucide-animated';
import { FilePlus2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { toolbarAnimatedIcon } from '@/components/pdf/toolbar-animated-icon';
import { RequiredMark } from '@/components/required-mark';
import { SignInRequired } from '@/components/sign-in-required';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import { bytesToBase64 } from '@/lib/bytes-to-base64';
import { DOCUMENT_EXTENSIONS, type DocumentSource, isDocumentPath } from '@/lib/document';
import { templatePreviewBlocks } from '@/lib/document/template-preview-blocks';
import { DOCUMENT_TEMPLATES, type DocumentTemplateId } from '@/lib/document/templates';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPCClient } from '@/lib/trpc';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { withContentKeys } from '@/lib/with-content-keys';

/** Rendered mini preview of a template document for gallery cards. */
function TemplatePreview({ doc }: { doc: unknown }) {
  const blocks = templatePreviewBlocks(doc);
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none block aspect-[3/4] w-full overflow-hidden rounded-sm border border-black/10 bg-white px-2.5 py-2 text-start text-black/80 shadow-sm"
    >
      {withContentKeys(blocks, (block) => JSON.stringify(block)).map(({ key, item: block }) => (
        <span
          key={key}
          className={
            block.kind === 'heading'
              ? `block truncate font-semibold ${block.level === 1 ? 'mb-1 text-micro' : 'mt-1 text-(length:calc(var(--text-micro)*5/6))'}`
              : 'block truncate text-(length:calc(var(--text-micro)*13/18)) leading-code text-black/60'
          }
        >
          {block.kind === 'listItem' ? `• ${block.text}` : block.text || '\u00a0'}
        </span>
      ))}
    </span>
  );
}

/** Empty state for the generic Document panel. */
export function DocumentEmptyState({
  panelId,
  onOpenSource,
}: {
  panelId: string;
  onOpenSource: (source: DocumentSource) => void;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const trpcClient = useTRPCClient();
  const client = trpcClient;
  const [url, setUrl] = useState('');
  const [path, setPath] = useState('');
  const [templateQuery, setTemplateQuery] = useState('');
  const [templateCategory, setTemplateCategory] = useState<string>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pathSubmitted, setPathSubmitted] = useState(false);
  const [urlSubmitted, setUrlSubmitted] = useState(false);
  const pathErrors = pathSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-open-path',
          label: t('document.pathPlaceholder', 'Workspace path, e.g. docs/report.md'),
          message: path.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const urlErrors = urlSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-open-url',
          label: t('document.openUrl', 'Document URL'),
          message: url.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const submitPath = () => {
    setPathSubmitted(true);
    if (!path.trim()) {
      focusFormField('document-open-path');
      return;
    }
    onOpenSource({ kind: 'path', path: path.trim() });
  };
  const submitUrl = () => {
    setUrlSubmitted(true);
    if (!url.trim()) {
      focusFormField('document-open-url');
      return;
    }
    onOpenSource({ kind: 'url', url: url.trim() });
  };

  useToolbarContributions(panelId, {
    menus: {
      file: [
        {
          id: 'document.open',
          label: t('document.open', 'Open document…'),
          icon: toolbarAnimatedIcon(FolderOpenIcon),
          onSelect: () => fileInputRef.current?.click(),
        },
        {
          id: 'document.new',
          label: t('document.new', 'New document'),
          icon: FilePlus2,
          submenu: (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map((template) => ({
            id: `document.new.${template}`,
            label: t(`document.template.${template}`, DOCUMENT_TEMPLATES[template].label),
            onSelect: () => onOpenSource({ kind: 'untitled', id: crypto.randomUUID(), template }),
          })),
        },
      ],
    },
    actions: [
      {
        id: 'document.open',
        label: t('document.open', 'Open document…'),
        icon: toolbarAnimatedIcon(FolderOpenIcon),
        onSelect: () => fileInputRef.current?.click(),
      },
    ],
    status: [
      {
        id: 'document.status',
        label: t('document.title', 'Document'),
        icon: toolbarAnimatedIcon(FileTextIcon),
      },
    ],
  });

  if (!session) return <SignInRequired />;

  const templateCategories = [
    ...new Set(
      (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map(
        (template) => DOCUMENT_TEMPLATES[template].category,
      ),
    ),
  ];
  const filteredTemplates = (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).filter(
    (template) => {
      const entry = DOCUMENT_TEMPLATES[template];
      if (templateCategory !== 'all' && entry.category !== templateCategory) return false;
      const needle = templateQuery.trim().toLowerCase();
      if (!needle) return true;
      return [entry.label, entry.description, entry.category]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    },
  );

  const upload = async (file: File) => {
    const data = await file.arrayBuffer();
    try {
      const result = await client.document.upload.mutate({
        name: file.name,
        dataBase64: bytesToBase64(new Uint8Array(data)),
      });
      onOpenSource({ kind: 'path', path: result.path });
    } catch {
      onOpenSource({ kind: 'file', name: file.name, data });
    }
  };

  return (
    <section
      aria-label={t('document.title', 'Document')}
      data-context="document"
      className="h-full min-w-0 overflow-y-auto bg-(--main-background)"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = [...event.dataTransfer.files].find((entry) => isDocumentPath(entry.name));
        if (file) void upload(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={DOCUMENT_EXTENSIONS.map((entry) => `.${entry}`).join(',')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void upload(file);
        }}
      />
      <Empty className="min-h-full min-w-0">
        <EmptyHeader className="min-w-0">
          <EmptyMedia variant="icon">
            <HoverAnimatedIcon icon={FileTextIcon} className="size-5" />
          </EmptyMedia>
          <EmptyTitle>{t('document.title', 'Document')}</EmptyTitle>
          <EmptyDescription>
            {t(
              'document.emptyHint',
              'Write in the editor, Typst, LaTeX or Markdown — or open a DOCX, PDF, HTML or text file. Drop a file here to start.',
            )}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="w-full max-w-3xl">
          <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            <div className="grid gap-2">
              <Input
                value={templateQuery}
                onChange={(event) => setTemplateQuery(event.target.value)}
                placeholder={t('document.templateSearch', 'Search templates…')}
                aria-label={t('document.templateSearch', 'Search templates…')}
                className="min-w-0 text-xs"
              />
              <div className="flex flex-wrap gap-1">
                {['all', ...templateCategories].map((category) => (
                  <Button
                    key={category}
                    size="sm"
                    variant={templateCategory === category ? 'default' : 'secondary'}
                    aria-pressed={templateCategory === category}
                    onClick={() => setTemplateCategory(category)}
                  >
                    {category === 'all'
                      ? t('document.templateCategoryAll', 'All')
                      : t(`document.templateCategory.${category}`, category)}
                  </Button>
                ))}
              </div>
            </div>
            {/* auto-fill + min(100%,…) stacks cards in narrow panels instead
                of squeezing them; Button's base whitespace-nowrap/shrink-0
                must be overridden or card text spills over neighbours. */}
            <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-2">
              {filteredTemplates.map((template) => (
                <Button
                  key={template}
                  variant="secondary"
                  className="h-auto w-full min-w-0 shrink flex-col items-stretch justify-start gap-1.5 overflow-hidden px-2.5 py-2.5 text-start whitespace-normal"
                  onClick={() =>
                    onOpenSource({ kind: 'untitled', id: crypto.randomUUID(), template })
                  }
                >
                  <TemplatePreview doc={DOCUMENT_TEMPLATES[template].doc} />
                  <span className="line-clamp-2 w-full min-w-0 text-xs font-medium [overflow-wrap:anywhere]">
                    {t(`document.template.${template}`, DOCUMENT_TEMPLATES[template].label)}
                  </span>
                  <span className="w-full min-w-0 text-mini font-normal tracking-wide uppercase opacity-50">
                    {t(
                      `document.templateCategory.${DOCUMENT_TEMPLATES[template].category}`,
                      DOCUMENT_TEMPLATES[template].category,
                    )}
                  </span>
                  <span className="line-clamp-3 w-full min-w-0 text-caption font-normal opacity-60 [overflow-wrap:anywhere]">
                    {t(
                      `document.template.${template}Hint`,
                      DOCUMENT_TEMPLATES[template].description,
                    )}
                  </span>
                </Button>
              ))}
            </div>
            {filteredTemplates.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground">
                {t('document.templateNoResults', 'No templates match your search.')}
              </p>
            ) : null}
            <Button
              className="mx-auto h-auto min-h-8 w-full max-w-md min-w-0 shrink whitespace-normal [overflow-wrap:anywhere]"
              onClick={() => fileInputRef.current?.click()}
            >
              <HoverAnimatedIcon icon={UploadIcon} className="size-4" />
              {t('document.upload', 'Upload document')}
            </Button>
            <div className="mx-auto w-full max-w-md">
              <FormErrorSummary errors={pathErrors} />
            </div>
            <div className="mx-auto flex w-full max-w-md min-w-0 items-end gap-2">
              <div className="grid min-w-0 flex-1 gap-1 text-start">
                <label htmlFor="document-open-path" className="text-xs font-medium">
                  {t('document.pathPlaceholder', 'Workspace path, e.g. docs/report.md')}
                  <RequiredMark />
                </label>
                <Input
                  id="document-open-path"
                  value={path}
                  aria-required
                  aria-invalid={pathErrors.length > 0 || undefined}
                  aria-describedby={pathErrors.length > 0 ? 'document-open-path-error' : undefined}
                  onChange={(event) => setPath(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') submitPath();
                  }}
                  placeholder={t('document.pathPlaceholder', 'Workspace path, e.g. docs/report.md')}
                  className="min-w-0 text-xs"
                />
                {pathErrors[0] ? (
                  <p id="document-open-path-error" className="text-xs text-destructive">
                    {pathErrors[0].message}
                  </p>
                ) : null}
              </div>
              <Button
                variant="secondary"
                className="h-auto min-h-8 min-w-0 shrink whitespace-normal [overflow-wrap:anywhere]"
                onClick={submitPath}
              >
                <HoverAnimatedIcon icon={FolderOpenIcon} className="size-4" />
                {t('document.openAction', 'Open')}
              </Button>
            </div>
            <div className="mx-auto w-full max-w-md">
              <FormErrorSummary errors={urlErrors} />
            </div>
            <div className="mx-auto flex w-full max-w-md min-w-0 items-end gap-2">
              <div className="grid min-w-0 flex-1 gap-1 text-start">
                <label htmlFor="document-open-url" className="text-xs font-medium">
                  {t('document.openUrl', 'Document URL')}
                  <RequiredMark />
                </label>
                <Input
                  id="document-open-url"
                  value={url}
                  aria-required
                  aria-invalid={urlErrors.length > 0 || undefined}
                  aria-describedby={urlErrors.length > 0 ? 'document-open-url-error' : undefined}
                  onChange={(event) => setUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') submitUrl();
                  }}
                  placeholder="https://example.com/document.pdf"
                  className="min-w-0 text-xs"
                />
                {urlErrors[0] ? (
                  <p id="document-open-url-error" className="text-xs text-destructive">
                    {urlErrors[0].message}
                  </p>
                ) : null}
              </div>
              <Button
                variant="secondary"
                className="h-auto min-h-8 min-w-0 shrink whitespace-normal [overflow-wrap:anywhere]"
                onClick={submitUrl}
              >
                <HoverAnimatedIcon icon={LinkIcon} className="size-4" />
                {t('document.openAction', 'Open')}
              </Button>
            </div>
          </div>
        </EmptyContent>
      </Empty>
    </section>
  );
}
