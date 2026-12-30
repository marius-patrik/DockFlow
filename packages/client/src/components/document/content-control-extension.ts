import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Extension, Node } from '@tiptap/react';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { addRepeatingItem } from '@/lib/document/add-repeating-item';
import { canEditContentControl } from '@/lib/document/can-edit-content-control';
import { contentControlDisplayText } from '@/lib/document/content-control-display-text';
import { CONTENT_CONTROL_CATALOGUE, type ContentControl } from '@/lib/document/content-controls';
import { normalizeContentControl } from '@/lib/document/normalize-content-control';
import { normalizeProtect } from '@/lib/document/normalize-protect';
import { protectionViolation } from '@/lib/document/protection-violation';
import { removeRepeatingItem } from '@/lib/document/remove-repeating-item';
import { setRepeatingItem } from '@/lib/document/set-repeating-item';

/**
 * Content control node (Word parity §11, structured document tags):
 * inline atom carrying the normalised ContentControl model; the node
 * view edits the value in place per kind (text, list, date, checkbox,
 * picture, repeating items, group children), HTML round-trips as
 * `<span data-content-control="<json>">display</span>`.
 * Contract: .agents/notes/requirements/document-content-controls.md.
 */

function loadProtect() {
  try {
    return normalizeProtect(JSON.parse(readScopedMirror('dockflow-document-protect') ?? '{}'));
  } catch (error) {
    ignoreCaughtError(
      'read document protect settings',
      error,
      'unreadable protect settings read as the defaults',
    );
    return normalizeProtect({});
  }
}

type Commit = (next: ContentControl, structural?: boolean) => void;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderControl(
  control: ContentControl,
  ancestors: ContentControl[],
  commit: Commit,
): HTMLElement {
  const root = el('span', 'dockflow-content-control');
  root.dataset.kind = control.kind;
  root.dataset.showAs = control.showAs;
  const label =
    control.title ||
    control.tag ||
    CONTENT_CONTROL_CATALOGUE.find((entry) => entry.kind === control.kind)?.label ||
    control.kind;
  root.dataset.ccLabel = label;
  if (control.colour) root.style.setProperty('--cc-colour', control.colour);
  root.append(el('span', 'dockflow-cc-tab', label));

  const editable = canEditContentControl(loadProtect(), control, 'edit-value', ancestors).allowed;
  const patch = (next: ContentControl, structural = false) => {
    // Re-check at dispatch: protect mode may have changed since render.
    if (!canEditContentControl(loadProtect(), control, 'edit-value', ancestors).allowed) return;
    commit(next, structural);
  };
  const body = el('span', 'dockflow-cc-body');

  switch (control.kind) {
    case 'rich-text':
    case 'plain-text': {
      const multiline = control.kind === 'rich-text' || control.allowParagraphs;
      const input = el(multiline ? 'textarea' : 'input', 'dockflow-cc-input');
      input.value = control.value;
      input.placeholder = control.placeholder;
      input.disabled = !editable;
      input.setAttribute('aria-label', label);
      if (input instanceof HTMLTextAreaElement) input.rows = 2;
      input.addEventListener('input', () => patch({ ...control, value: input.value }));
      body.append(input);
      break;
    }
    case 'combo-box': {
      const input = el('input', 'dockflow-cc-input');
      const listId = `cc-list-${control.id}`;
      input.value = control.value;
      input.placeholder = control.placeholder;
      input.disabled = !editable;
      input.setAttribute('list', listId);
      input.setAttribute('aria-label', label);
      const list = el('datalist', '');
      list.id = listId;
      for (const option of control.options) {
        const item = el('option', '');
        item.value = option.value;
        item.label = option.label;
        list.append(item);
      }
      input.addEventListener('input', () => patch({ ...control, value: input.value }));
      body.append(input, list);
      break;
    }
    case 'drop-down-list':
    case 'building-block-gallery': {
      const select = el('select', 'dockflow-cc-input');
      select.disabled = !editable;
      select.setAttribute('aria-label', label);
      const placeholder = el('option', '', control.placeholder);
      placeholder.value = '';
      select.append(placeholder);
      for (const option of control.options) {
        const item = el('option', '', option.label);
        item.value = option.value;
        select.append(item);
      }
      select.value = control.value;
      select.addEventListener('change', () => patch({ ...control, value: select.value }, true));
      body.append(select);
      break;
    }
    case 'date-picker': {
      const input = el('input', 'dockflow-cc-input');
      input.type = 'date';
      input.value = control.value;
      input.disabled = !editable;
      input.setAttribute('aria-label', label);
      input.addEventListener('change', () => patch({ ...control, value: input.value }, true));
      body.append(input);
      break;
    }
    case 'checkbox': {
      const input = el('input', 'dockflow-cc-checkbox');
      input.type = 'checkbox';
      input.checked = control.checked;
      input.disabled = !editable;
      input.setAttribute('aria-label', label);
      input.addEventListener('change', () => patch({ ...control, checked: input.checked }, true));
      body.append(input);
      break;
    }
    case 'picture': {
      if (control.pictureSrc) {
        const image = el('img', 'dockflow-cc-picture');
        image.src = control.pictureSrc;
        image.alt = control.pictureAlt;
        body.append(image);
      } else {
        body.append(el('span', 'dockflow-cc-placeholder', control.placeholder));
      }
      break;
    }
    case 'repeating-section': {
      const list = el('span', 'dockflow-cc-items');
      control.items.forEach((item, index) => {
        const row = el('span', 'dockflow-cc-item');
        const input = el('input', 'dockflow-cc-input');
        input.value = item;
        input.placeholder = control.placeholder;
        input.disabled = !editable;
        input.setAttribute('aria-label', `${label} ${index + 1}`);
        input.addEventListener('input', () => patch(setRepeatingItem(control, index, input.value)));
        const remove = el('button', 'dockflow-cc-item-button', '×');
        remove.type = 'button';
        remove.disabled = !editable;
        remove.setAttribute('aria-label', 'Remove item');
        remove.addEventListener('click', () => patch(removeRepeatingItem(control, index), true));
        row.append(input, remove);
        list.append(row);
      });
      const add = el('button', 'dockflow-cc-item-button', '+');
      add.type = 'button';
      add.disabled = !editable;
      add.setAttribute('aria-label', 'Add item');
      add.addEventListener('click', () => patch(addRepeatingItem(control), true));
      list.append(add);
      body.append(list);
      break;
    }
    case 'group': {
      const children = el('span', 'dockflow-cc-children');
      control.children.forEach((child, index) => {
        children.append(
          renderControl(child, [...ancestors, control], (nextChild, structural) => {
            const nextChildren = control.children.map((entry, i) =>
              i === index ? nextChild : entry,
            );
            patch({ ...control, children: nextChildren }, structural);
          }),
        );
      });
      body.append(children);
      break;
    }
  }
  root.append(body);
  return root;
}

export const ContentControlNode = Node.create({
  name: 'contentControl',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      control: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-content-control');
          if (!raw) return null;
          try {
            return normalizeContentControl(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document content control attribute',
              error,
              'a malformed content-control attribute reads as no control',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-content-control': JSON.stringify(normalizeContentControl(attributes.control)),
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-content-control]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const control = normalizeContentControl(node.attrs.control);
    return [
      'span',
      { ...HTMLAttributes, class: 'dockflow-content-control', 'data-kind': control.kind },
      contentControlDisplayText(control) || control.placeholder,
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = el('span', 'dockflow-cc-host');
      dom.contentEditable = 'false';
      let lastDispatched = '';
      const render = (control: ContentControl) => {
        dom.replaceChildren(
          renderControl(control, [], (next, structural) => {
            const pos = typeof getPos === 'function' ? getPos() : undefined;
            if (pos === undefined) return;
            const normalized = normalizeContentControl(next);
            lastDispatched = structural ? '' : JSON.stringify(normalized);
            const current = editor.state.doc.nodeAt(pos);
            if (!current) return;
            editor.view.dispatch(
              editor.state.tr.setNodeMarkup(pos, undefined, {
                ...current.attrs,
                control: normalized,
              }),
            );
          }),
        );
      };
      render(normalizeContentControl(node.attrs.control));
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'contentControl') return false;
          const control = normalizeContentControl(updated.attrs.control);
          // Typing inside the view already shows the new value; a
          // rebuild would drop focus and the caret.
          if (JSON.stringify(control) === lastDispatched) return true;
          render(control);
          return true;
        },
        stopEvent: (event) => {
          const target = event.target as HTMLElement;
          return Boolean(target.closest('input, select, textarea, button'));
        },
        ignoreMutation: () => true,
      };
    };
  },
});

const protectionKey = new PluginKey('contentControlProtection');

/**
 * Protection enforcement (§11 box 4 / §9): every doc-changing
 * transaction is checked with the pure engine against the protect
 * settings the Review bar persists. Form-filling lets only content
 * control values and legacy form field results change; lockContent /
 * cannotDelete hold in every mode.
 */
export function contentControlProtectionPlugin(): Plugin {
  return new Plugin({
    key: protectionKey,
    filterTransaction: (tr, state) => {
      if (!tr.docChanged) return true;
      const protect = loadProtect();
      if (protect.mode === 'none') {
        // Fast path: no locked control in the old doc, no check.
        let locked = false;
        state.doc.descendants((node) => {
          if (node.type.name !== 'contentControl') return true;
          const check = (control: ContentControl): boolean =>
            control.lockContent ||
            control.lockDeletion ||
            control.cannotDelete ||
            control.children.some(check);
          if (check(normalizeContentControl(node.attrs.control))) locked = true;
          return !locked;
        });
        if (!locked) return true;
      }
      return protectionViolation(state.doc.toJSON(), tr.doc.toJSON(), protect) === null;
    },
  });
}

export const ContentControlProtectionExtension = Extension.create({
  name: 'contentControlProtection',
  addProseMirrorPlugins() {
    return [contentControlProtectionPlugin()];
  },
});
