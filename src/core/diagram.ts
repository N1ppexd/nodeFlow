import type { GraphData, NodeData, NodeId } from './types.js';

/** Assign stable, portable identifiers without conflating numeric and string IDs. */
export function diagramIds(data: GraphData): Map<NodeId, string> {
  const ids = new Map<NodeId, string>();
  data.nodes.forEach((node, index) => {
    if (ids.has(node.id)) throw new Error(`Duplicate node ID: ${String(node.id)}`);
    ids.set(node.id, `n${index}`);
  });
  for (const link of data.links) {
    if (!ids.has(link.source) || !ids.has(link.target)) {
      throw new Error(`Link refers to a missing node: ${String(link.source)} -> ${String(link.target)}`);
    }
  }
  return ids;
}

export function inferTerminators(nodes: NodeData[], links: GraphData['links'], terminators: Set<NodeId>): void {
  const incoming = new Set<NodeId>(), outgoing = new Set<NodeId>();
  for (const link of links) {
    outgoing.add(link.source);
    incoming.add(link.target);
    if (!link.directed) { incoming.add(link.source); outgoing.add(link.target); }
  }
  for (const node of nodes) {
    if (!terminators.has(node.id)) continue;
    if (!incoming.has(node.id) && outgoing.has(node.id)) node.kind = 'start';
    else if (incoming.has(node.id) && !outgoing.has(node.id)) node.kind = 'end';
  }
}

/** FlowEditor cannot represent self-links or parallel links other than opposite arrows. */
export function validateFlowLinks(links: GraphData['links']): void {
  const pairs = new Map<NodeId, Map<NodeId, boolean>>();
  for (const link of links) {
    if (link.source === link.target) throw new Error(`FlowChart does not support self-links: ${String(link.source)}`);
    const forward = pairs.get(link.source)?.get(link.target);
    const reverse = pairs.get(link.target)?.get(link.source);
    if (forward !== undefined || (reverse !== undefined && (!link.directed || !reverse))) {
      throw new Error(`FlowChart does not support duplicate links between ${String(link.source)} and ${String(link.target)}`);
    }
    if (!pairs.has(link.source)) pairs.set(link.source, new Map());
    pairs.get(link.source)!.set(link.target, !!link.directed);
  }
}
