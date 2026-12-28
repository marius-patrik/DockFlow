/**
 * Split-editor scroll sync (UX §20 Code editor: split-editor sync
 * scroll option). Editors showing the same file register under its
 * path; scrolling one publishes its scrollTop to the others so split
 * views of one file stay aligned. Applying a remote position marks
 * that exact value as an echo, so the receiving editor's own scroll
 * event does not bounce it back. Different files never interact, and
 * disposing removes the editor from its path group.
 */
export interface EditorScrollSyncHandle {
  publish: (scrollTop: number) => void;
  dispose: () => void;
}

export interface EditorScrollSync {
  register: (path: string, apply: (scrollTop: number) => void) => EditorScrollSyncHandle;
}

export function createEditorScrollSync(): EditorScrollSync {
  const groups = new Map<
    string,
    Set<{ apply: (scrollTop: number) => void; echo: number | null }>
  >();

  return {
    register(path, apply) {
      const member = { apply, echo: null as number | null };
      let group = groups.get(path);
      if (!group) {
        group = new Set();
        groups.set(path, group);
      }
      group.add(member);

      return {
        publish(scrollTop) {
          if (member.echo === scrollTop) {
            member.echo = null;
            return;
          }
          member.echo = null;
          for (const other of group) {
            if (other === member) continue;
            other.echo = scrollTop;
            other.apply(scrollTop);
          }
        },
        dispose() {
          group.delete(member);
          if (group.size === 0) groups.delete(path);
        },
      };
    },
  };
}
