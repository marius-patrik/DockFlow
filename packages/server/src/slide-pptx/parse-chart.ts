import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { decodeXml } from './decode-xml';
import { EMU_PER_INCH } from './emu-per-inch';

export function parseChart(xml: string, chartXml: string | undefined): SlideShape | null {
  const off = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
  const ext = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
  if (!off || !ext || !chartXml) return null;
  const chartType = chartXml.includes('<c:lineChart')
    ? 'line'
    : chartXml.includes('<c:doughnutChart')
      ? 'doughnut'
      : chartXml.includes('<c:pieChart')
        ? 'pie'
        : chartXml.includes('<c:areaChart')
          ? 'area'
          : chartXml.includes('<c:scatterChart')
            ? 'scatter'
            : chartXml.includes('<c:radarChart')
              ? 'radar'
              : chartXml.includes('<c:barDir val="bar"')
                ? 'bar'
                : 'column';
  const series = [...chartXml.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].map((m, i) => {
    const name = m[1]!.match(/<c:tx>[\s\S]*?<c:v>([\s\S]*?)<\/c:v>/)?.[1];
    const values = [
      ...(m[1]!.match(/<c:val>([\s\S]*?)<\/c:val>/)?.[1] ?? '').matchAll(/<c:v>([\s\S]*?)<\/c:v>/g),
    ].map((v) => Number(v[1]) || 0);
    const color = m[1]!.match(/<a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
    return {
      name: name ? decodeXml(name) : `Series ${i + 1}`,
      values,
      color: color ? `#${color.toLowerCase()}` : '#2563eb',
    };
  });
  const categories = [
    ...(chartXml.match(/<c:cat>([\s\S]*?)<\/c:cat>/)?.[1] ?? '').matchAll(
      /<c:v>([\s\S]*?)<\/c:v>/g,
    ),
  ].map((v) => decodeXml(v[1] ?? ''));
  if (series.length === 0) return null;
  return makeSlideShape({
    kind: 'chart',
    name: 'Chart',
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    chart: { chartType, categories, series },
  });
}
