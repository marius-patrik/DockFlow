import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Node } from '@tiptap/react';
import type { DocumentChart } from '../../functions/chart';
import { chartBoxStyle } from '../../functions/chart-box-style';
import { chartSvg } from '../../functions/chart-svg';
import { chartToText } from '../../functions/chart-to-text';
import { normalizeChart } from '../../functions/normalize-chart';
import { arrangeAttribute, withArrangeStyle } from './arrange-attribute';

/**
 * Chart block (Word parity §3 Illustrations): atom node carrying the
 * normalised DocumentChart model; the node view renders the pure
 * engine's SVG at real cm size, and HTML carries
 * `data-document-chart` JSON so export agrees with the editor.
 * Contract: .agents/requirements/document-charts.md.
 */
export const DocumentChartNode = Node.create({
  name: 'documentChart',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      ...arrangeAttribute(),
      chart: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-document-chart');
          if (!raw) return null;
          try {
            return normalizeChart(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document chart attribute',
              error,
              'a malformed chart attribute reads as no chart',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const chart = normalizeChart(attributes.chart);
          return {
            'data-document-chart': JSON.stringify(chart),
            style: withArrangeStyle(chartBoxStyle(chart), attributes.arrange),
            role: 'img',
            'aria-label': chart.altText || chartToText(chart),
          };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-document-chart]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const chart = normalizeChart(node.attrs.chart as DocumentChart);
    return ['div', { ...HTMLAttributes, class: 'dockflow-document-chart' }, chartToText(chart)];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'dockflow-document-chart';
      const render = (attrs: Record<string, unknown>) => {
        const chart = normalizeChart(attrs.chart);
        dom.setAttribute('style', withArrangeStyle(chartBoxStyle(chart), attrs.arrange));
        dom.setAttribute('role', 'img');
        dom.setAttribute('aria-label', chart.altText || chartToText(chart));
        dom.innerHTML = chartSvg(chart);
        const svg = dom.querySelector('svg');
        if (svg) {
          svg.setAttribute('width', '100%');
          svg.setAttribute('height', '100%');
          svg.setAttribute('style', 'display:block');
        }
      };
      render(node.attrs);
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'documentChart') return false;
          render(updated.attrs);
          return true;
        },
      };
    };
  },
});
