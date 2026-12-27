import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { DockviewReact, type DockviewReadyEvent, themeDark } from 'dockview-react';
import { motion } from 'motion/react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthControls } from '@/components/AuthControls';
import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import { TRPCProvider } from '@/lib/trpc';
import { DataPanel } from '@/panels/DataPanel';
import { FlowPanel } from '@/panels/FlowPanel';
import { OverviewPanel } from '@/panels/OverviewPanel';
import { TerminalPanel } from '@/panels/TerminalPanel';
import { VirtualPanel } from '@/panels/VirtualPanel';
import type { AppRouter } from '@/server/trpc';

const ComponentsPanel = lazy(() =>
  import('@/panels/ComponentsPanel').then((module) => ({ default: module.ComponentsPanel })),
);
const EditorPanel = lazy(() =>
  import('@/panels/EditorPanel').then((module) => ({ default: module.EditorPanel })),
);

function LazyComponentsPanel() {
  return (
    <Suspense
      fallback={<div className="p-4 text-sm text-muted-foreground">Loading components…</div>}
    >
      <ComponentsPanel />
    </Suspense>
  );
}

function LazyEditorPanel() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-muted-foreground">Loading Monaco…</div>}>
      <EditorPanel />
    </Suspense>
  );
}

const components = {
  overview: OverviewPanel,
  flow: FlowPanel,
  virtual: VirtualPanel,
  data: DataPanel,
  components: LazyComponentsPanel,
  terminal: TerminalPanel,
  editor: LazyEditorPanel,
};

const languages = [
  { code: 'en', label: 'EN' },
  { code: 'cs', label: 'CS' },
  { code: 'sk', label: 'SK' },
] as const;

function DockflowLayout() {
  const { t, i18n } = useTranslation();

  const onReady = (event: DockviewReadyEvent) => {
    const overview = event.api.addPanel({
      id: 'overview',
      component: 'overview',
      title: t('overview'),
    });
    event.api.addPanel({
      id: 'components',
      component: 'components',
      title: t('components'),
      position: { referencePanel: overview, direction: 'within' },
    });
    const flow = event.api.addPanel({
      id: 'flow',
      component: 'flow',
      title: t('flow'),
      position: { referencePanel: overview, direction: 'right' },
    });
    event.api.addPanel({
      id: 'editor',
      component: 'editor',
      title: t('editor'),
      position: { referencePanel: flow, direction: 'within' },
    });
    event.api.addPanel({
      id: 'virtual',
      component: 'virtual',
      title: t('virtual'),
      position: { referencePanel: overview, direction: 'below' },
    });
    const data = event.api.addPanel({
      id: 'data',
      component: 'data',
      title: t('data'),
      position: { referencePanel: flow, direction: 'below' },
    });
    event.api.addPanel({
      id: 'terminal',
      component: 'terminal',
      title: t('terminal'),
      position: { referencePanel: data, direction: 'within' },
    });
    overview.api.setActive();
  };

  return (
    <div className="dark flex h-dvh flex-col bg-background text-foreground">
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4"
      >
        <div>
          <h1 className="text-base font-semibold leading-tight">{t('title')}</h1>
          <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-1">
          {languages.map((language) => (
            <Button
              key={language.code}
              size="sm"
              variant={i18n.language === language.code ? 'default' : 'ghost'}
              onClick={() => void i18n.changeLanguage(language.code)}
            >
              {language.label}
            </Button>
          ))}
          <AuthControls />
        </div>
      </motion.header>
      <main className="min-h-0 flex-1">
        <DockviewReact
          className="dockview-theme-dark h-full"
          theme={themeDark}
          components={components}
          onReady={onReady}
        />
      </main>
    </div>
  );
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [httpBatchLink({ url: '/api/trpc' })],
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <TooltipProvider>
          <DockflowLayout />
        </TooltipProvider>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
