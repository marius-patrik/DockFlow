import { useMutation } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { addRecentProject } from '@/lib/kicad/add-recent-project';
import { applyTitleBlockToBoard } from '@/lib/kicad/apply-title-block-to-board';
import { applyTitleBlockToSchematic } from '@/lib/kicad/apply-title-block-to-schematic';
import type { Board } from '@/lib/kicad/board';
import { clearRecentProjects } from '@/lib/kicad/clear-recent-projects';
import { normalizeRecentProjects } from '@/lib/kicad/normalize-recent-projects';
import type { TitleBlockEdit } from '@/lib/kicad/project-home';
import type { ProjectTemplate, RecentProject } from '@/lib/kicad/project-templates';
import { projectTreeGroups } from '@/lib/kicad/project-tree-groups';
import { recentProjectSummary } from '@/lib/kicad/recent-project-summary';
import { removeRecentProject } from '@/lib/kicad/remove-recent-project';
import type { Schematic } from '@/lib/kicad/schematic';
import { PAPER_SIZES_MM } from '@/lib/kicad/schematic-graphics';
import { searchRecentProjects } from '@/lib/kicad/search-recent-projects';
import { templateGallery } from '@/lib/kicad/template-gallery';
import { toggleRecentPin } from '@/lib/kicad/toggle-recent-pin';
import { useTRPC } from '@/lib/trpc';

/**
 * Project home section (slice 41, §1): recent projects (pin/remove/
 * clear/search/missing, per-account persisted), grouped project tree,
 * templates gallery with outline previews + user-template directory
 * scan, and the title-block / page-settings editor applied to the
 * live schematic and board.
 */
export function ProjectHomeSection({
  board,
  schematic,
  accountKey,
  projectName,
  filePaths,
  templateId,
  onSelectTemplate,
  onOpenProject,
  onSchematicChange,
  onBoardChange,
}: {
  board: Board;
  schematic: Schematic;
  accountKey: string;
  projectName: string;
  filePaths: string[];
  templateId: string;
  onSelectTemplate: (id: string) => void;
  onOpenProject: (name: string) => void;
  onSchematicChange: (next: Schematic) => void;
  onBoardChange: (next: Board) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const scan = useMutation(trpc.kicad.projectHome.scanUserTemplates.mutationOptions());
  const storageKey = `dockflow-kicad-recent-${accountKey}`;
  const [recent, setRecent] = useState<RecentProject[]>(() => {
    try {
      const raw = readScopedMirror(storageKey);
      const parsed = raw ? normalizeRecentProjects(JSON.parse(raw)) : [];
      return parsed.length
        ? parsed
        : addRecentProject([], { path: `projects/${projectName}`, name: projectName });
    } catch {
      return addRecentProject([], { path: `projects/${projectName}`, name: projectName });
    }
  });
  const [recentQuery, setRecentQuery] = useState('');
  const [galleryQuery, setGalleryQuery] = useState('');
  const [category, setCategory] = useState('');
  const [userTemplates, setUserTemplates] = useState<ProjectTemplate[]>([]);
  const [scanReport, setScanReport] = useState('');
  const templateRef = useRef<HTMLInputElement>(null);
  const setup = schematic.pageSetup;
  const [paper, setPaper] = useState(setup.paper);
  const [portrait, setPortrait] = useState(setup.portrait);
  const [fields, setFields] = useState({
    title: setup.titleBlock.title,
    date: setup.titleBlock.date,
    revision: setup.titleBlock.revision,
    company: setup.titleBlock.company,
    comment: setup.titleBlock.comments[0] ?? '',
  });

  const persistRecent = (next: RecentProject[]) => {
    setRecent(next);
    try {
      writeScopedMirror(storageKey, JSON.stringify(next));
    } catch {
      // Recent list is a convenience mirror; state above still applies.
    }
  };
  const summary = recentProjectSummary(recent);
  const visibleRecent = searchRecentProjects(recent, recentQuery);
  const groups = useMemo(() => projectTreeGroups(filePaths), [filePaths]);
  const gallery = useMemo(
    () =>
      templateGallery({
        query: galleryQuery,
        category: category || undefined,
        userTemplates,
      }),
    [galleryQuery, category, userTemplates],
  );

  const onTemplateFiles = async (list: FileList) => {
    const files = await Promise.all(
      [...list].map(async (file) => ({
        path: file.webkitRelativePath || file.name,
        text: await file.text(),
      })),
    );
    const result = await scan.mutateAsync({ files });
    setUserTemplates(result.templates.map((entry) => entry.template));
    setScanReport(
      t('kicadProjectHome.scanReport', {
        count: result.templates.length,
        errors: result.errors.length,
      }) +
        (result.errors.length
          ? `\n${result.errors.map((error) => `${error.directory}: ${error.message}`).join('\n')}`
          : ''),
    );
  };

  const applyTitleBlock = () => {
    const edit: TitleBlockEdit = {
      paper,
      portrait,
      titleBlock: {
        title: fields.title,
        date: fields.date,
        revision: fields.revision,
        company: fields.company,
        comments: fields.comment ? [fields.comment] : [],
      },
    };
    onSchematicChange(applyTitleBlockToSchematic(schematic, edit));
    onBoardChange(applyTitleBlockToBoard(board, edit));
  };

  return (
    <section className="space-y-3">
      <h3 className="font-medium">{t('kicadProjectHome.title')}</h3>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{t('kicadProjectHome.recent')}</span>
          <span className="text-muted-foreground">
            {t('kicadProjectHome.recentSummary', {
              total: summary.total,
              pinned: summary.pinned,
              missing: summary.missing,
            })}
          </span>
          <Input
            aria-label={t('kicadProjectHome.searchRecent')}
            placeholder={t('kicadProjectHome.searchRecent')}
            value={recentQuery}
            onChange={(event) => setRecentQuery(event.target.value)}
            className="w-44"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => persistRecent(clearRecentProjects(recent))}
          >
            {t('kicadProjectHome.clearRecent')}
          </Button>
        </div>
        <ul className="space-y-1">
          {visibleRecent.map((entry) => (
            <li key={entry.path} className="flex flex-wrap items-center gap-2">
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 shrink truncate text-start underline-offset-2 hover:underline"
                disabled={entry.missing}
                onClick={() => {
                  persistRecent(addRecentProject(recent, { path: entry.path, name: entry.name }));
                  onOpenProject(entry.name);
                }}
              >
                {entry.pinned ? '📌 ' : ''}
                {entry.name}
              </Button>
              <span className="min-w-0 shrink truncate text-muted-foreground">{entry.path}</span>
              {entry.missing ? (
                <span className="text-destructive">{t('kicadProjectHome.missing')}</span>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => persistRecent(toggleRecentPin(recent, entry.path))}
              >
                {entry.pinned ? t('kicadProjectHome.unpin') : t('kicadProjectHome.pin')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => persistRecent(removeRecentProject(recent, entry.path))}
              >
                {t('kicadProjectHome.remove')}
              </Button>
            </li>
          ))}
          {visibleRecent.length === 0 ? (
            <li className="text-muted-foreground">{t('kicadProjectHome.noRecent')}</li>
          ) : null}
        </ul>
      </div>

      <div className="space-y-1">
        <span className="font-medium">{t('kicadProjectHome.tree')}</span>
        {groups.map((group) => (
          <div key={group.id}>
            <span className="text-muted-foreground">
              {t(`kicadProjectHome.group.${group.id}`)} ({group.entries.length})
            </span>
            <ul className="list-disc ps-5">
              {group.entries.map((entry) => (
                <li key={entry.path} className="min-w-0 truncate">
                  {entry.path}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{t('kicadProjectHome.templates')}</span>
          <Input
            aria-label={t('kicadProjectHome.searchTemplates')}
            placeholder={t('kicadProjectHome.searchTemplates')}
            value={galleryQuery}
            onChange={(event) => setGalleryQuery(event.target.value)}
            className="w-44"
          />
          <select
            aria-label={t('kicadProjectHome.category')}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded border bg-transparent px-2 py-1"
          >
            <option value="">{t('kicadProjectHome.allCategories')}</option>
            {gallery.categories.map((entry) => (
              <option key={entry.category} value={entry.category}>
                {entry.category} ({entry.count})
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => templateRef.current?.click()}>
            {t('kicadProjectHome.scanUserTemplates')}
          </Button>
          <input
            ref={templateRef}
            type="file"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files?.length) void onTemplateFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
          {gallery.cards.map((card) => (
            <Button
              variant="plain"
              size="none"
              key={`${card.source}-${card.template.id}`}
              type="button"
              aria-pressed={templateId === card.template.id}
              onClick={() => onSelectTemplate(card.template.id)}
              className={`min-w-0 shrink space-y-1 whitespace-normal rounded border p-2 text-start ${
                templateId === card.template.id ? 'border-primary' : ''
              }`}
            >
              <svg
                viewBox="0 0 100 100"
                className="h-20 w-full"
                role="img"
                aria-label={card.template.name}
              >
                <rect
                  x={card.preview.outline.x}
                  y={card.preview.outline.y}
                  width={card.preview.outline.width}
                  height={card.preview.outline.height}
                  fill="none"
                  stroke="currentColor"
                />
                {card.preview.holes.map((hole) => (
                  <circle
                    key={`${hole.x}-${hole.y}`}
                    cx={hole.x}
                    cy={hole.y}
                    r={hole.r}
                    fill="none"
                    stroke="currentColor"
                  />
                ))}
              </svg>
              <span className="block font-medium">{card.template.name}</span>
              <span className="block text-muted-foreground">
                {card.template.category} · {card.template.board.widthMm}×
                {card.template.board.heightMm} mm · {card.template.board.copperLayers}L
                {card.source === 'user' ? ` · ${t('kicadProjectHome.userTemplate')}` : ''}
              </span>
              <span className="block text-muted-foreground">{card.template.description}</span>
            </Button>
          ))}
        </div>
        {scanReport ? (
          <pre className="whitespace-pre-wrap rounded border p-2">{scanReport}</pre>
        ) : null}
      </div>

      <div className="space-y-2">
        <span className="font-medium">{t('kicadProjectHome.titleBlock')}</span>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t('kicadProjectHome.paper')}
            value={paper}
            onChange={(event) => setPaper(event.target.value)}
            className="rounded border bg-transparent px-2 py-1"
          >
            {Object.keys(PAPER_SIZES_MM).map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={portrait}
              onChange={(event) => setPortrait(event.target.checked)}
            />
            {t('kicadProjectHome.portrait')}
          </label>
          {(
            [
              ['title', 'fieldTitle'],
              ['date', 'fieldDate'],
              ['revision', 'fieldRevision'],
              ['company', 'fieldCompany'],
              ['comment', 'fieldComment'],
            ] as const
          ).map(([key, label]) => (
            <Input
              key={key}
              aria-label={t(`kicadProjectHome.${label}`)}
              placeholder={t(`kicadProjectHome.${label}`)}
              value={fields[key]}
              onChange={(event) => setFields({ ...fields, [key]: event.target.value })}
              className="w-36"
            />
          ))}
          <Button size="sm" onClick={applyTitleBlock}>
            {t('kicadProjectHome.applyTitleBlock')}
          </Button>
        </div>
        <p className="text-muted-foreground">
          {t('kicadProjectHome.titleBlockCurrent', {
            paper: setup.paper,
            title: setup.titleBlock.title || '—',
            revision: setup.titleBlock.revision || '—',
          })}
        </p>
      </div>
    </section>
  );
}
