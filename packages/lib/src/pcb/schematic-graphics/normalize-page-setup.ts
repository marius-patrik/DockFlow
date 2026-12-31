import type { PageSetup } from '@dockflow/lib/document-types';
import { defaultPageSetup } from '@dockflow/lib/pcb/schematic-graphics/default-page-setup';

export function normalizePageSetup(input: Partial<PageSetup> | undefined, paper = 'A4'): PageSetup {
  const base = defaultPageSetup(input?.paper ?? paper);
  const tb = input?.titleBlock;
  return {
    paper: base.paper,
    portrait: input?.portrait === true,
    marginsMm: Math.max(0, Math.min(50, Number(input?.marginsMm) || 10)),
    titleBlock: {
      title: String(tb?.title ?? ''),
      date: String(tb?.date ?? ''),
      revision: String(tb?.revision ?? ''),
      company: String(tb?.company ?? ''),
      comments: Array.isArray(tb?.comments) ? tb.comments.slice(0, 9).map(String) : [],
    },
  };
}
