export function toggleId<T extends string>(
  state: { visible: T[]; hidden: T[] },
  id: T,
): { visible: T[]; hidden: T[] } {
  if (state.visible.includes(id)) {
    // Never hide the last visible entry: an empty toolbar/column set
    // would strand the user with no way back in-panel.
    if (state.visible.length <= 1) return state;
    return {
      visible: state.visible.filter((entry) => entry !== id),
      hidden: [...state.hidden, id],
    };
  }
  return {
    visible: [...state.visible, id],
    hidden: state.hidden.filter((entry) => entry !== id),
  };
}
