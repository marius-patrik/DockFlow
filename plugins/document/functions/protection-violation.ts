import { canEditContentControl } from './can-edit-content-control';
import { collectContentControls } from './collect-content-controls';
import type { ContentControl, DocNode } from './content-controls';
import { str } from './content-controls-str';
import { isLegacyFormField } from './is-legacy-form-field';
import { normalizeContentControl } from './normalize-content-control';
import type { ProtectSettings } from './review';

/** Strip the parts form-filling may change: control values + legacy results. */
function stripFillable(node: DocNode): DocNode {
  const next: DocNode = { ...node };
  if (node.type === 'contentControl') {
    const strip = (control: ContentControl): ContentControl => ({
      ...control,
      value: '',
      checked: false,
      items: [],
      pictureSrc: '',
      children: control.children.map(strip),
    });
    next.attrs = { ...node.attrs, control: strip(normalizeContentControl(node.attrs?.control)) };
  }
  if (node.type === 'field' && isLegacyFormField(str(node.attrs?.instruction, 2000))) {
    next.attrs = { ...node.attrs, result: '' };
  }
  if (node.content) next.content = node.content.map(stripFillable);
  return next;
}

function controlValueSignature(control: ContentControl): string {
  return JSON.stringify({
    value: control.value,
    checked: control.checked,
    items: control.items,
    pictureSrc: control.pictureSrc,
    children: control.children.map(controlValueSignature),
  });
}

/**
 * Whole-document protection check for the editor plugin. Returns a
 * refusal reason, or null when the change is allowed:
 * - lockContent / lockDeletion / cannotDelete hold in every mode;
 * - form-filling: only control values + legacy field results differ;
 * - read-only: nothing differs;
 * - comments/revisions: control values and deletions are refused,
 *   other editing (comment/revision marks) is the Review bar's domain.
 */
export function protectionViolation(
  oldDoc: unknown,
  newDoc: unknown,
  protect: ProtectSettings,
): string | null {
  const before = collectContentControls(oldDoc);
  const after = new Map(collectContentControls(newDoc).map((entry) => [entry.control.id, entry]));
  const byId = new Map(before.map((candidate) => [candidate.control.id, candidate.control]));
  for (const entry of before) {
    const ancestors = entry.ancestorIds
      .map((id) => byId.get(id))
      .filter((node): node is ContentControl => Boolean(node));
    const next = after.get(entry.control.id);
    if (!next) {
      const verdict = canEditContentControl(protect, entry.control, 'delete', ancestors);
      if (!verdict.allowed) return verdict.reason;
      continue;
    }
    if (
      controlValueSignature(entry.control) !== controlValueSignature(next.control) &&
      !canEditContentControl(protect, entry.control, 'edit-value', ancestors).allowed
    ) {
      return canEditContentControl(protect, entry.control, 'edit-value', ancestors).reason;
    }
  }
  if (protect.mode !== 'none') {
    const beforeIds = new Set(before.map((entry) => entry.control.id));
    if ([...after.keys()].some((id) => !beforeIds.has(id))) {
      return `blocked-by-${protect.mode}`;
    }
  }
  if (protect.mode === 'form-filling' || protect.mode === 'read-only') {
    const strip = protect.mode === 'form-filling' ? stripFillable : (node: DocNode) => node;
    const oldStripped = JSON.stringify(strip((oldDoc ?? {}) as DocNode));
    const newStripped = JSON.stringify(strip((newDoc ?? {}) as DocNode));
    if (oldStripped !== newStripped) return `blocked-by-${protect.mode}`;
  }
  return null;
}
