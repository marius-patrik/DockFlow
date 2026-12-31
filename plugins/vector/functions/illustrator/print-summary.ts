import { flattenerDecision } from './flattener-decision';
import type { VectorDocument } from './model';
import { normalizePrintSettings } from './normalize-print-settings';
import {
  type LinkEntry,
  linkInventory,
  type PrintPage,
  type PrintSettings,
  planPrintPages,
  preflight,
} from './prepress';
import { separationsReport } from './separations-report';

/** Print Summary (§21): plan, preflight, plates, links and warnings in
 * one readout for the panel Summary section and MCP agents. */
export function printSummary(doc: VectorDocument, input: PrintSettings) {
  const settings = normalizePrintSettings(input);
  const plan: PrintPage[] = planPrintPages(doc, settings);
  const flight = preflight(doc);
  const links: LinkEntry[] = linkInventory(doc);
  return {
    pages: plan.length,
    plan,
    copies: settings.copies,
    collate: settings.collate,
    output: settings.output,
    media: `${settings.mediaWidth}×${settings.mediaHeight}pt ${settings.orientation}`,
    warnings: flight.issues,
    summary: flight.summary,
    ok: flight.ok,
    links,
    flattener: flattenerDecision(doc, settings),
    separations: separationsReport(doc, settings),
  };
}
