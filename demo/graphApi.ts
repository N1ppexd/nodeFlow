import { ROOT_KIND, type GraphHandle, type NodeGraphHandle } from '../src';

/**
 * A node graph handle whose `loadText` also lays the graph out: as a tree when the data has a root, otherwise
 * with the force layout (pinned nodes, e.g. those with `@ x,y`, stay put), then fits the view.
 */
export function arrangeOnLoad(handle: NodeGraphHandle): GraphHandle {
  return {
    ...handle,
    loadText: (text: string) => {
      handle.loadText(text);
      const rooted = handle.getData().nodes.some(n => n.kind === ROOT_KIND);
      handle.arrange(rooted ? 'tree' : 'force');
      handle.fitView();
    },
  };
}
