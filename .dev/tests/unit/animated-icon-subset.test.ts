import { describe, expect, test } from 'bun:test';
import { buildAnimatedIconSubset, usedAnimatedIcons } from '../../scripts/animated-icon-subset';

/**
 * Barrel-import rule (.agents/AGENTS.md, Performance): lucide-animated
 * is bundled as a generated used-icons subset (rsbuild alias ->
 * .dev/scripts/animated-icon-subset.ts), because rspack does not
 * tree-shake its barrel. These tests pin the extraction against the
 * dist bundle's real shape: self-contained aliased-import blocks keyed
 * by `<var>.displayName`, export names that differ from their var
 * (FILE_TEXT -> FileTextIcon), and underscore vars.
 */
const pkg = `
// src/icons/AArrowDown.tsx
import { motion } from "motion/react";

// src/utils/cn.ts
function cn(...classes) { return classes.filter(Boolean).join(" "); }

// src/icons/AArrowDown.tsx
import { jsx } from "react/jsx-runtime";
var AArrowDownIcon = () => jsx("div", { className: cn("a") });
AArrowDownIcon.displayName = "AArrowDownIcon";
// src/icons/FileText.tsx
import { jsx as jsx2 } from "react/jsx-runtime";
var FILE_TEXT = () => jsx2("div", { className: cn("f") });
FILE_TEXT.displayName = "FILE_TEXT";
// src/icons/Search.tsx
import { jsx as jsx3 } from "react/jsx-runtime";
var SearchIcon = () => jsx3("div", { className: cn("s") });
SearchIcon.displayName = "SearchIcon";

export {
  AArrowDownIcon,
  FILE_TEXT as FileTextIcon,
  SearchIcon
};
`;

describe('animated icon subset', () => {
  test('collects value imports by exported name, skipping type imports', () => {
    const used = usedAnimatedIcons([
      `import { SearchIcon, FileTextIcon as Doc } from 'lucide-animated';`,
      `import type { SearchIcon } from 'lucide-animated';`,
      `import { type AArrowDownIcon } from "lucide-animated";`,
      `export { SearchIcon } from 'lucide-animated';`,
    ]);
    expect([...used].sort()).toEqual(['FileTextIcon', 'SearchIcon']);
  });

  test('namespace import is refused by name', () => {
    expect(() => usedAnimatedIcons([`import * as icons from 'lucide-animated';`])).toThrow(
      'namespace import cannot be subset',
    );
  });

  test('subset contains exactly the used blocks, re-exported under import names', () => {
    const subset = buildAnimatedIconSubset(pkg, new Set(['SearchIcon', 'FileTextIcon']));
    expect(subset).toContain('var SearchIcon');
    expect(subset).toContain('var FILE_TEXT');
    // Exactly the two used icon blocks, no others.
    expect(subset.match(/\.displayName = /g)).toHaveLength(2);
    expect(subset).toContain('export { FILE_TEXT as FileTextIcon, SearchIcon };');
    // cn is shared by every block and declared once in the subset.
    expect(subset.match(/function cn/g)).toHaveLength(1);
  });

  test('an icon the package does not export fails loudly', () => {
    expect(() => buildAnimatedIconSubset(pkg, new Set(['NopeIcon']))).toThrow(
      'cannot extract NopeIcon',
    );
  });
});
