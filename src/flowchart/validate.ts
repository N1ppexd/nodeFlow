import type { GraphData, LinkData, NodeData, NodeId } from '../core/types.js';

export interface FlowIssue {
  level: 'error' | 'warning';
  code: 'no-start' | 'multiple-starts' | 'no-end' | 'unreachable' | 'dead-end' | 'end-has-outgoing' | 'decision-branches' | 'decision-unlabeled';
  message: string;
  nodeId?: NodeId;
}

/**
 * Checks a flowchart for structural problems. Start and end nodes are nodes with kind "start" / "end";
 * decisions have kind "decision". Undirected links count as flowing both ways.
 */
export function validateFlowchart(data: GraphData): FlowIssue[] {
  const issues: FlowIssue[] = [];
  if (!data.nodes.length) return issues;

  const title = (n: NodeData) => `"${n.label ?? n.id}"`;
  const outgoing = (n: NodeData): LinkData[] =>
    data.links.filter(l => l.source === n.id || (!l.directed && l.target === n.id));
  const next = (l: LinkData, from: NodeId): NodeId => (l.source === from ? l.target : l.source);

  const starts = data.nodes.filter(n => n.kind === 'start');
  const ends = data.nodes.filter(n => n.kind === 'end');

  if (!starts.length) {
    issues.push({ level: 'warning', code: 'no-start', message: 'No start node (give one node the kind "start").' });
  }
  starts.slice(1).forEach(n => issues.push({
    level: 'warning', code: 'multiple-starts', nodeId: n.id, message: `${title(n)} is an extra start node.`,
  }));
  if (!ends.length) {
    issues.push({ level: 'warning', code: 'no-end', message: 'No end node (give a node the kind "end").' });
  }

  if (starts.length) {
    const seen = new Set<NodeId>(starts.map(n => n.id));
    const queue = [...seen];
    while (queue.length) {
      const id = queue.pop()!;
      for (const l of outgoing({ id })) {
        const to = next(l, id);
        if (!seen.has(to)) { seen.add(to); queue.push(to); }
      }
    }
    data.nodes.filter(n => !seen.has(n.id)).forEach(n => issues.push({
      level: 'error', code: 'unreachable', nodeId: n.id, message: `${title(n)} cannot be reached from the start.`,
    }));
  }

  for (const n of data.nodes) {
    const out = outgoing(n);
    if (n.kind === 'end') {
      if (out.length) issues.push({ level: 'warning', code: 'end-has-outgoing', nodeId: n.id, message: `End node ${title(n)} has outgoing links.` });
    } else if (!out.length) {
      issues.push({ level: 'warning', code: 'dead-end', nodeId: n.id, message: `${title(n)} leads nowhere.` });
    }
    if (n.kind === 'decision' && out.length) {
      if (out.length < 2) {
        issues.push({ level: 'warning', code: 'decision-branches', nodeId: n.id, message: `Decision ${title(n)} has only one branch.` });
      } else if (out.some(l => !l.label)) {
        issues.push({ level: 'warning', code: 'decision-unlabeled', nodeId: n.id, message: `Decision ${title(n)} has an unlabeled branch.` });
      }
    }
  }
  return issues;
}
