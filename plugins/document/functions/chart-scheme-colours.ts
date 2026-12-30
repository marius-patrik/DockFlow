import { CHART_COLOUR_SCHEMES } from './chart';

export function chartSchemeColours(id: string): string[] {
  return (
    CHART_COLOUR_SCHEMES.find((scheme) => scheme.id === id)?.colours ??
    CHART_COLOUR_SCHEMES[0]?.colours ??
    []
  );
}
