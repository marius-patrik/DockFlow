import { DockviewReact, type DockviewReadyEvent, themeDark } from 'dockview-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DataPanel } from '@/panels/DataPanel';
import { FlowPanel } from '@/panels/FlowPanel';
import { OverviewPanel } from '@/panels/OverviewPanel';
import { VirtualPanel } from '@/panels/VirtualPanel';

const components = {
  overview: OverviewPanel,
  flow: FlowPanel,
  virtual: VirtualPanel,
  data: DataPanel,
};

const languages = [
  { code: 'en', label: 'EN' },
  { code: 'cs', label: 'CS' },
  { code: 'sk', label: 'SK' },
] as const;

export default function App() {
  const { t, i18n } = useTranslation();

  const onReady = (event: DockviewReadyEvent) => {
    const overview = event.api.addPanel({
      id: 'overview',
      component: 'overview',
      title: t('overview'),
    });
    event.api.addPanel({
      id: 'flow',
      component: 'flow',
      title: t('flow'),
      position: { referencePanel: overview, direction: 'right' },
    });
    event.api.addPanel({
      id: 'virtual',
      component: 'virtual',
      title: t('virtual'),
      position: { referencePanel: overview, direction: 'below' },
    });
    event.api.addPanel({
      id: 'data',
      component: 'data',
      title: t('data'),
      position: { referencePanel: 'flow', direction: 'below' },
    });
  };

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <div>
          <h1 className="text-base font-semibold leading-tight">{t('title')}</h1>
          <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex gap-1">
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
        </div>
      </header>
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
