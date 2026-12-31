import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { RootErrorBoundary } from './components/root-error-boundary';
import { i18nReady } from './i18n';
import { installPixelSnapVars } from './lib/pixel-snap/install-pixel-snap-vars';
import { generatedClientPlugins } from './lib/plugins.generated.client';
import './index.css';
import './tabular-numbers.css';
import './colour-vision.css';
import './focus-ring.css';
import './forced-colors.css';
import './scrollbars.css';
import './text-flow.css';
import './ux-foundations.css';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { initialiseActiveEndpoint } from '@dockflow/plugin-remote/functions/remote-servers/initialise-active-endpoint';

// Point every endpoint at the persisted server synchronously,
// before first render/query: native first launch must never query
// the Tauri asset origin while the lazy startup gate loads.
try {
  initialiseActiveEndpoint();
} catch (error) {
  console.error('[dockflow] endpoint initialisation failed:', error);
}

// Hairlines snap to the physical pixel grid at fractional scaling
// (125%/150%) before first paint, and re-snap on display change.
installPixelSnapVars();

// Client plugins (Cordis plan D4): the host and the Cordis facade
// load only when the generated index names a plugin, so a
// zero-plugin core pays no bundle cost for the plugin system.
if (generatedClientPlugins.length > 0) {
  void import('./lib/start-client-plugins')
    .then((host) => host.startClientPlugins())
    .catch((error: unknown) => {
      console.error('[plugins] client host failed to start:', error);
    });
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

// Locale chunks (EN included) load async for the bundle budget; first
// render waits for them so no string flashes untranslated. A failed
// chunk still renders (fallback keys) rather than a blank page.
void i18nReady
  .catch((error: unknown) => {
    ignoreCaughtError(
      'load locale chunk in index',
      error,
      'locale chunk failed; render with fallback keys',
    );
  })
  .then(() => {
    createRoot(rootElement).render(
      <StrictMode>
        <RootErrorBoundary>
          <App />
        </RootErrorBoundary>
      </StrictMode>,
    );
  });
