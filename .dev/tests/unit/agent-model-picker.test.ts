import { describe, expect, test } from 'bun:test';
import i18next from 'i18next';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import type { GatewayModels } from '../../../plugins/agent/components/agent/agent-view';
import { ModelPicker } from '../../../plugins/agent/components/agent/agent-view-model-picker';

/**
 * Regression (#1851): the agent composer's model selector truncated
 * long model names at a fixed width and the gateway dot beside it was
 * a bare unexplained circle. Rendered output is the behaviour: the
 * trigger sizes to the name up to a cap and names the full selected
 * model, the custom-model input is wide with its full value, and the
 * gateway state is readable text, not colour alone.
 */
const i18n = i18next.createInstance();
await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      translation: {
        model: 'Model',
        customModel: 'Custom model',
        gatewayDown: 'Model gateway unreachable',
      },
    },
  },
});

function render(model: string, gateway: GatewayModels | undefined): string {
  return renderToString(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(ModelPicker, { model, onModelChange: () => {}, gateway }),
    ),
  );
}

const LONG_MODEL = 'provider/some-very-long-model-name-that-used-to-truncate';

describe('agent model picker (#1851)', () => {
  test('selector sizes to the model name and names it in full', () => {
    const html = render(LONG_MODEL, { gateway: 'up', models: [LONG_MODEL, 'other-model'] });
    expect(html).toContain('w-auto min-w-44 max-w-[min(24rem,70vw)]');
    // The picker keeps its content width so toolbar neighbours
    // (mic button) cannot overlap the trigger label.
    expect(html).toContain('flex shrink-0 items-center gap-1.5');
    expect(html).toContain(`aria-label="Model: ${LONG_MODEL}"`);
    expect(html).toContain(LONG_MODEL);
  });

  test('default selection reads "Server default", never the sentinel value', () => {
    const html = render('', { gateway: 'down', models: [] });
    expect(html).toContain('aria-label="Model: Server default"');
    expect(html).toContain('>Server default<');
  });

  test('gateway up states the available model count as a status', () => {
    const html = render('other-model', { gateway: 'up', models: ['other-model', 'second'] });
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-label="Model gateway up · 2 models available"');
  });

  test('gateway down is visible text beside the dot, never colour alone', () => {
    const html = render('', { gateway: 'down', models: [] });
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-label="Model gateway unreachable"');
    expect(html).toContain('text-destructive');
    expect(html).toContain('>Model gateway unreachable<');
  });

  test('custom model input is wide and carries its full value', () => {
    const html = render(LONG_MODEL, { gateway: 'up', models: ['other-model'] });
    expect(html).toContain('w-56 max-w-[min(20rem,60vw)]');
    expect(html).toContain(`value="${LONG_MODEL}"`);
    expect(html).toContain('aria-label="Custom model name"');
  });
});
