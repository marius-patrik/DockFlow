import type {
  PluginContext,
  PluginIndex,
  PluginIndexDiagnostic,
  PluginScopeState,
} from '@dockflow/lib/plugin';
import type { PluginFolderRoots } from './plugin-scan';

export interface PluginLoader {
  /** The currently composed index (entries in load order). */
  index: PluginIndex;
  /** Composition plus load diagnostics from the latest scan. */
  diagnostics: PluginIndexDiagnostic[];
  context: PluginContext;
  reload: (installState: PluginScopeState) => Promise<PluginIndex>;
  dispose: () => Promise<void>;
}

export interface PluginLoaderOptions extends PluginFolderRoots {
  installState: PluginScopeState;
  log?: (message: string) => void;
}
