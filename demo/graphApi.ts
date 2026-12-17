import type { GraphHandle, NodeGraphHandle } from '../src';

/**
 * A node graph handle whose `loadText` also lays the graph out with `arrange('auto')`: a tree when the root has at most
 * two children, radial when it has more, force when there is no root (pinned nodes, e.g. those with `@ x,y`, stay put).
 * Undo starts from the arranged graph.
 */
export function arrangeOnLoad(handle: NodeGraphHandle): GraphHandle {
  return {
    ...handle,
    loadText: (text: string) => {
      handle.loadText(text);
      handle.arrange('auto');
      handle.clearHistory();
    },
  };
}
