import { ROOT_KIND, type GraphData, type GraphHandle, type NodeGraphHandle } from '../src';

const MAX_ROOT_CHILDREN = 2;

/** True when the data has a root with at most two direct children, the only trees the demo arranges automatically. */
export function isSmallTree(data: GraphData): boolean {
  const root = data.nodes.find(n => n.kind === ROOT_KIND);
  if (!root) return false;
  const children = new Set<string | number>();
  for (const l of data.links) {
    if (l.source === root.id && l.target !== root.id) children.add(l.target);
    else if (l.target === root.id && l.source !== root.id) children.add(l.source);
  }
  return children.size <= MAX_ROOT_CHILDREN;
}

/**
 * A node graph handle whose `loadText` also lays the graph out: as a tree when the data has a root with at most two children,
 * radially when the root has more children, and with the force layout when it has no root (pinned nodes, e.g. those with `@ x,y`, stay put); then fits the view.
 */
export function arrangeOnLoad(handle: NodeGraphHandle): GraphHandle {
  return {
    ...handle,
    loadText: (text: string) => {
      handle.loadText(text);
      const data = handle.getData();
      if (isSmallTree(data)) handle.arrange('tree');
      else handle.arrange(data.nodes.some(n => n.kind === ROOT_KIND) ? 'radial' : 'force');
      handle.fitView();
    },
  };
}
