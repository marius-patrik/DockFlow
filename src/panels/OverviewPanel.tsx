import { Dialog } from '@base-ui/react/dialog';
import { RocketIcon, SparklesIcon } from 'lucide-animated';
import { Database, LayoutDashboard, Workflow } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { siBun, siGithub, siPostgresql, siReact, siTauri, siTypescript } from 'simple-icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAppStore } from '@/store/app-store';

const stack = [
  'Rsbuild',
  'React 19',
  'TypeScript',
  'Tauri 2',
  'Bun',
  'Dockview',
  'React Flow',
  'i18next',
  'Zustand',
  'PostgreSQL',
  'Drizzle',
  'Lucide Animated',
  'Simple Icons',
  'TanStack Virtual',
  'Tailwind CSS 4',
  'shadcn/ui',
  'Base UI',
  'Biome',
  'tRPC',
  'TanStack Query',
  'xterm.js',
  'Monaco',
  'Motion',
  'Dagre',
];

const brandIcons = [siReact, siTypescript, siBun, siTauri, siPostgresql, siGithub];

export function OverviewPanel() {
  const { t } = useTranslation();
  const { counter, increment, reset, selectedNode } = useAppStore();

  return (
    <div className="h-full overflow-auto bg-background p-4 text-foreground">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mx-auto grid max-w-3xl gap-4"
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SparklesIcon size={20} animateOnHover />
              {t('overview')}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-wrap gap-1.5">
              {stack.map((item) => (
                <motion.span
                  key={item}
                  whileHover={{ scale: 1.08 }}
                  className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs text-secondary-foreground"
                >
                  {item}
                </motion.span>
              ))}
            </div>
            <div className="flex items-center gap-3 text-muted-foreground">
              {brandIcons.map((icon) => (
                <svg
                  key={icon.slug}
                  role="img"
                  aria-label={icon.title}
                  viewBox="0 0 24 24"
                  className="size-5 fill-current"
                >
                  <title>{icon.title}</title>
                  <path d={icon.path} />
                </svg>
              ))}
              <RocketIcon size={22} animateOnHover />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <LayoutDashboard className="size-4" />
                {t('counter')}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <span className="min-w-10 text-3xl font-semibold tabular-nums">{counter}</span>
              <Button onClick={increment}>{t('increment')}</Button>
              <Button variant="outline" onClick={reset}>
                {t('reset')}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Workflow className="size-4" />
                {t('selectedNode')}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <p className="text-sm text-muted-foreground">{selectedNode ?? t('none')}</p>
              <Dialog.Root>
                <Dialog.Trigger render={<Button variant="secondary" />}>
                  <Database />
                  {t('openDialog')}
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Backdrop className="fixed inset-0 bg-black/60" />
                  <Dialog.Popup className="fixed left-1/2 top-1/2 w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xl">
                    <Dialog.Title className="text-lg font-semibold">
                      {t('dialogTitle')}
                    </Dialog.Title>
                    <Dialog.Description className="mt-2 text-sm text-muted-foreground">
                      {t('dialogBody')}
                    </Dialog.Description>
                    <div className="mt-5 flex justify-end">
                      <Dialog.Close render={<Button />}>{t('close')}</Dialog.Close>
                    </div>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </CardContent>
          </Card>
        </div>
      </motion.div>
    </div>
  );
}
