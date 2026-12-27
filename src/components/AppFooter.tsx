import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Database, GitBranch, Globe, PanelsTopLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusBarOmnibar } from '@/components/Omnibar';
import { StatusBarSettingsButton } from '@/components/SettingsButton';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useSession } from '@/lib/auth-client';
import { panelTitle, retitlePanels } from '@/lib/layout';
import { useActiveToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

const languages = [
  { code: 'en', label: 'English' },
  { code: 'cs', label: 'Čeština' },
  { code: 'sk', label: 'Slovenčina' },
] as const;

export function AppFooter() {
  const { i18n } = useTranslation();
  const trpc = useTRPC();

  const changeLanguage = async (code: string | null) => {
    if (!code) return;
    await i18n.changeLanguage(code);
    retitlePanels();
  };
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const contributions = useActiveToolbarContributions();

  const health = useQuery({
    ...trpc.health.queryOptions(),
    refetchInterval: 15_000,
  });
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const dirty = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;

  return (
    <footer className="flex h-8 shrink-0 items-center gap-3 border-t border-border px-3 text-xs text-muted-foreground">
      {gitStatus.data ? (
        <span className="flex items-center gap-1.5">
          <GitBranch className="size-3.5" />
          <span className="font-medium text-foreground">{gitStatus.data.branch}</span>
          {gitStatus.data.ahead > 0 ? (
            <span className="flex items-center">
              <ArrowUp className="size-3" />
              {gitStatus.data.ahead}
            </span>
          ) : null}
          {gitStatus.data.behind > 0 ? (
            <span className="flex items-center">
              <ArrowDown className="size-3" />
              {gitStatus.data.behind}
            </span>
          ) : null}
          {dirty > 0 ? <Badge variant="secondary">{dirty} changed</Badge> : <span>clean</span>}
        </span>
      ) : (
        <span className="flex items-center gap-1.5">
          <GitBranch className="size-3.5" /> {session ? 'no repository' : 'sign in for git'}
        </span>
      )}

      <Separator orientation="vertical" className="h-4" />
      <span className="flex items-center gap-1.5">
        <Database className="size-3.5" />
        {health.isError
          ? 'API offline'
          : health.data
            ? `database: ${health.data.database}`
            : 'checking…'}
      </span>

      <StatusBarOmnibar />
      <StatusBarSettingsButton />

      {contributions.status.map((item) => (
        <span key={item.id} className="flex items-center gap-1.5">
          {item.icon ? <item.icon className="size-3.5" /> : null}
          {item.label}
        </span>
      ))}

      <div className="ml-auto flex items-center gap-3">
        <span className="flex items-center gap-1.5">
          <PanelsTopLeft className="size-3.5" />
          {activePanelId ? panelTitle(activePanelId) : 'no panel'} · {panelIds.length} open
        </span>
        <Separator orientation="vertical" className="h-4" />
        <span className="flex items-center gap-1.5">
          <Globe className="size-3.5" />
          <Select value={i18n.language} onValueChange={(code) => void changeLanguage(code)}>
            <SelectTrigger
              size="sm"
              className="h-6 border-none bg-transparent px-1 text-xs shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent side="top" align="end">
              {languages.map((language) => (
                <SelectItem key={language.code} value={language.code}>
                  {language.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </span>
      </div>
    </footer>
  );
}
