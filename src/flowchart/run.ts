import type { GraphData, LinkData, NodeData, NodeId } from '../core/types.js';

/** One way forward from the current node. */
export interface RunChoice {
  to: NodeId;
  label?: string;
}

export interface RunState {
  /**
   * idle: not started. ready: one way forward. waiting: several ways forward, a choice is needed.
   * done: stopped on an end node. stuck: no way forward from a non-end node.
   */
  status: 'idle' | 'ready' | 'waiting' | 'done' | 'stuck';
  /** The node the run is on, with its `data`; null while idle. */
  node: NodeData | null;
  choices: RunChoice[];
  /** Node ids in the order they were visited (repeats when the chart loops). */
  path: NodeId[];
}

/**
 * Walks a flowchart one node at a time, from the start node (kind "start", else the first node with no
 * incoming link). It only tracks position: act on `node.data` yourself when the run reaches a node.
 * Undirected links can be walked both ways.
 */
export class FlowRunner {
  private nodes = new Map<NodeId, NodeData>();
  private links: LinkData[];
  private path: NodeId[] = [];

  constructor(data: GraphData) {
    data.nodes.forEach(n => this.nodes.set(n.id, n));
    this.links = data.links;
  }

  get state(): RunState {
    const node = this.path.length ? this.nodes.get(this.path[this.path.length - 1])! : null;
    const choices = node ? this.choicesFrom(node.id) : [];
    const status: RunState['status'] = !node ? 'idle'
      : node.kind === 'end' ? 'done'
      : !choices.length ? 'stuck'
      : choices.length > 1 ? 'waiting' : 'ready';
    return { status, node, choices, path: [...this.path] };
  }

  /** Moves to the start node. Returns the new state; stays idle if the chart has no nodes. */
  start(): RunState {
    const targets = new Set(this.links.map(l => l.target));
    const first = [...this.nodes.values()].find(n => n.kind === 'start')
      ?? [...this.nodes.values()].find(n => !targets.has(n.id))
      ?? [...this.nodes.values()][0];
    this.path = first ? [first.id] : [];
    return this.state;
  }

  /**
   * Advances one node. Starts the run when idle. With several ways forward, `choice` picks one,
   * by target id or link label (case-insensitive); without it the state stays "waiting".
   */
  step(choice?: NodeId | string): RunState {
    const s = this.state;
    if (s.status === 'idle') return this.start();
    if (s.status === 'done' || s.status === 'stuck') return s;
    const pick = choice === undefined
      ? (s.choices.length === 1 ? s.choices[0] : undefined)
      : s.choices.find(c => c.to === choice)
        ?? s.choices.find(c => c.label?.toLowerCase() === String(choice).toLowerCase());
    if (pick) this.path.push(pick.to);
    return this.state;
  }

  reset(): RunState {
    this.path = [];
    return this.state;
  }

  private choicesFrom(id: NodeId): RunChoice[] {
    const out: RunChoice[] = [];
    for (const l of this.links) {
      if (l.source === id) out.push({ to: l.target, label: l.label });
      else if (!l.directed && l.target === id) out.push({ to: l.source, label: l.label });
    }
    return out;
  }
}
