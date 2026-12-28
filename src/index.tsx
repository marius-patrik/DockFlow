import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { i18nReady } from './i18n';
import { installPixelSnapVars } from './lib/pixel-snap/install-pixel-snap-vars';
import './index.css';
import './tabular-numbers.css';
import './colour-vision.css';
import './focus-ring.css';
import './forced-colors.css';
import './scrollbars.css';
import './text-flow.css';
import './ux-foundations.css';

// Hairlines snap to the physical pixel grid at fractional scaling
// (125%/150%) before first paint, and re-snap on display change.
installPixelSnapVars();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

// Locale chunks (EN included) load async for the bundle budget; first
// render waits for them so no string flashes untranslated. A failed
// chunk still renders (fallback keys) rather than a blank page.
void i18nReady
  .catch(() => undefined)
  .then(() => {
    createRoot(rootElement).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
