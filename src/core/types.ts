export type NodeId = string | number;

/** Node `kind` that marks a node graph's root: the tree layouts start from it and mind maps keep one at all times. */
export const ROOT_KIND = 'root';

export interface NodeData {
  id: NodeId;
  /** The node's title. Defaults to the id. */
  label?: string;
  group?: number;
  /** Free-form type tag (e.g. "start", "decision", "npc"). Flowcharts draw known kinds with their own shape. */
  kind?: string;
  /** Any JSON-serialisable payload attached to the node. */
  data?: Record<string, unknown>;
  x?: number;
  y?: number;
  pinned?: boolean;
  /** Numeric weight (cost, capacity, score...) for algorithms such as shortest path. Unset = no weight. */
  weight?: number;
  /** Blocks of text attached to the node; they move with it. */
  notes?: NoteData[];
}

/** A block of text attached to a node. It isn't part of the graph itself: links, physics, validation and runs ignore it. */
export interface NoteData {
  /** Wrapped to the note's width; `\n` starts a new line. */
  text: string;
  /** Offset of the note's centre from the node's centre, in world units. Without both, the note sits beside the node. */
  dx?: number;
  dy?: number;
}

/** A note together with where it is attached, as reported by selections and events. */
export interface AttachedNote extends NoteData {
  /** The node it belongs to. */
  node: NodeId;
  /** Its place in the node's `notes`. */
  index: number;
}

export interface LinkData {
  source: NodeId;
  target: NodeId;
  /** Draws an arrow from source to target. Default: false. */
  directed?: boolean;
  /** Text on the link (drawn by flowcharts, e.g. "Yes" / "No"). */
  label?: string;
  /** Numeric weight (distance, cost...) for traversal algorithms. Unset = no weight. */
  weight?: number;
  /** Manual flowchart route in world coordinates, excluding the node centres. Preserved in JSON. */
  waypoints?: { x: number; y: number }[];
}

export interface GraphData {
  nodes: NodeData[];
  links: LinkData[];
}

/** Internal node with simulation state. */
export interface GraphNode {
  id: NodeId;
  label: string;
  group: number;
  kind?: string;
  data?: Record<string, unknown>;
  x: number;
  y: number;
  vx: number;
  vy: number;
  deg: number;
  pinned: boolean;
  weight?: number;
  notes: GraphNote[];
}

/** Internal note. Its position always follows from the owner's, so whatever moves the node moves the note. */
export interface GraphNote {
  owner: GraphNode;
  text: string;
  /** Offset from the owner's centre; null = placed beside the node automatically. */
  offset: { x: number; y: number } | null;
}

export interface GraphLink {
  s: GraphNode;
  t: GraphNode;
  directed: boolean;
  label?: string;
  weight?: number;
  waypoints?: { x: number; y: number }[];
}

export interface Selection {
  node: NodeData | null;
  link: LinkData | null;
  /** The selected note; its node is not selected at the same time. */
  note: AttachedNote | null;
  /** Every selected node (more than one after a box or ctrl-click selection). `node` is the last one picked. */
  nodes: NodeData[];
}

/** Right-click on the canvas. x/y are canvas pixel coordinates, `world` the matching graph position. */
export interface ContextMenuInfo {
  node: NodeData | null;
  link: LinkData | null;
  note: AttachedNote | null;
  x: number;
  y: number;
  world: { x: number; y: number };
}
