import type { AttachedNote, GraphData, GraphLink, GraphNode, GraphNote, LinkData, NodeData, NoteData } from './types.js';

/** Deep copy of a JSON-serialisable value, so callers never share mutable state with the graph. */
const cloneData = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export function nodeToData(n: GraphNode): NodeData {
  const d: NodeData = { id: n.id, label: n.label, group: n.group, x: Math.round(n.x), y: Math.round(n.y), pinned: n.pinned };
  if (n.kind) d.kind = n.kind;
  if (n.data) d.data = cloneData(n.data);
  if (n.weight !== undefined) d.weight = n.weight;
  if (n.notes.length) d.notes = n.notes.map(noteToData);
  if (n.members.length) d.members = [...n.members];
  if (n.parent) d.parent = n.parent.id;
  return d;
}

export function noteToData(note: GraphNote): NoteData {
  const { text, offset } = note;
  return offset ? { text, dx: Math.round(offset.x), dy: Math.round(offset.y) } : { text };
}

export const attachedNote = (note: GraphNote): AttachedNote =>
  ({ node: note.owner.id, index: note.owner.notes.indexOf(note), ...noteToData(note) });

/** `directedByDefault`: a link that doesn't mention `directed` would get an arrow, so one without has to say so. */
function linkToData(l: GraphLink, directedByDefault: boolean): LinkData {
  const d: LinkData = { source: l.s.id, target: l.t.id };
  if (l.directed) d.directed = true;
  else if (directedByDefault) d.directed = false;
  if (l.label) d.label = l.label;
  if (l.kind) d.kind = l.kind;
  if (l.sourceLabel) d.sourceLabel = l.sourceLabel;
  if (l.targetLabel) d.targetLabel = l.targetLabel;
  if (l.parent) d.parent = l.parent.id;
  if (l.weight !== undefined) d.weight = l.weight;
  if (l.waypoints) d.waypoints = l.waypoints.map(p => ({ ...p }));
  return d;
}

/** Weights must be finite numbers; anything else means no weight. */
export const validWeight = (w: unknown): number | undefined => (typeof w === 'number' && Number.isFinite(w) ? w : undefined);

/** A note's offset from its data: both parts must be finite numbers, otherwise the note is placed automatically. */
export const noteOffset = ({ dx, dy }: Pick<NoteData, 'dx' | 'dy'>): GraphNote['offset'] =>
  (Number.isFinite(dx) && Number.isFinite(dy) ? { x: dx!, y: dy! } : null);

/** Sets a link's kind and end texts from data; empty text means none. */
function setLinkText(link: GraphLink, l: LinkData): void {
  for (const key of ['kind', 'sourceLabel', 'targetLabel'] as const) {
    if (l[key]) link[key] = String(l[key]);
  }
}

function notesFromData(owner: GraphNode, notes: NoteData[] | undefined): GraphNote[] {
  if (notes == null) return [];
  if (!Array.isArray(notes) || notes.some(note => typeof note?.text !== 'string')) {
    throw new Error('Node notes must be an array of { text, dx?, dy? }');
  }
  return notes.map(note => ({ owner, text: note.text, offset: noteOffset(note) }));
}

/** Checks a node's member lines and copies them. */
export function memberLines(members: string[] | undefined | null): string[] {
  if (members == null) return [];
  if (!Array.isArray(members) || members.some(m => typeof m !== 'string')) throw new Error('Node members must be an array of strings');
  return [...members];
}

/** Whether `node` is `container` or lies inside it, at any depth. */
export function isInside(node: GraphNode | null, container: GraphNode): boolean {
  for (let n = node; n; n = n.parent) if (n === container) return true;
  return false;
}

/** Graph model: nodes, links and the operations that keep them consistent. */
export class Graph {
  nodes: GraphNode[] = [];
  links: GraphLink[] = [];
  /** Multigraph: allow any number of links between the same two nodes. */
  multi = false;
  /** Whether links whose data doesn't say if they are directed get arrows, as in flowcharts. */
  directedByDefault = false;

  setData(data: GraphData): void {
    const byId = new Map<GraphNode['id'], GraphNode>();
    this.nodes = data.nodes.map(n => {
      const node: GraphNode = {
        id: n.id,
        label: n.label ?? String(n.id),
        group: n.group ?? 0,
        kind: n.kind,
        data: n.data ? cloneData(n.data) : undefined,
        x: n.x ?? (Math.random() - .5) * 200,
        y: n.y ?? (Math.random() - .5) * 200,
        vx: 0, vy: 0, deg: 0,
        pinned: n.pinned ?? (n.x != null && n.y != null),
        weight: validWeight(n.weight),
        notes: [],
        members: memberLines(n.members),
        parent: null,
      };
      node.notes = notesFromData(node, n.notes);
      byId.set(node.id, node);
      return node;
    });
    data.nodes.forEach((n, i) => {
      if (n.parent != null) this.setParent(this.nodes[i], byId.get(n.parent) ?? null);
    });
    this.links = [];
    for (const l of data.links) {
      const s = byId.get(l.source), t = byId.get(l.target);
      const link = s && t ? this.addLink(s, t, !!(l.directed ?? this.directedByDefault)) : null;
      if (link && l.label) link.label = l.label;
      if (link) setLinkText(link, l);
      if (link && l.parent != null) link.parent = byId.get(l.parent);
      if (link) link.weight = validWeight(l.weight);
      if (link && l.waypoints !== undefined) {
        if (!Array.isArray(l.waypoints) || l.waypoints.length < 2 || l.waypoints.some((p, i, points) =>
          !p || typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)
          || (i > 0 && p.x !== points[i - 1].x && p.y !== points[i - 1].y))) {
          throw new Error('Link waypoints must contain at least two finite, orthogonally connected x/y points');
        }
        link.waypoints = l.waypoints.map(p => ({ x: p.x, y: p.y }));
      }
    }
  }

  toData(): GraphData {
    return {
      nodes: this.nodes.map(nodeToData),
      links: this.links.map(l => this.linkToData(l)),
    };
  }

  linkToData(l: GraphLink): LinkData {
    return linkToData(l, this.directedByDefault);
  }

  addNode(pos: { x: number; y: number }, linkTo: GraphNode | null = null, directed = false): GraphNode {
    const node: GraphNode = {
      id: 'n' + Date.now() + Math.floor(Math.random() * 1000),
      label: 'New', group: linkTo ? linkTo.group : 0,
      x: pos.x, y: pos.y, vx: 0, vy: 0, deg: 0, pinned: false, notes: [], members: [], parent: null,
    };
    this.nodes.push(node);
    if (linkTo) this.addLink(linkTo, node, directed);
    return node;
  }

  /** Opposite directed links (A->B and B->A) may coexist; any other duplicate of a pair is rejected unless `multi` is set. */
  addLink(a: GraphNode, b: GraphNode, directed = false): GraphLink | null {
    if (a === b && !this.multi) return null;
    const duplicate = !this.multi && this.links.some(l => {
      const samePair = (l.s === a && l.t === b) || (l.s === b && l.t === a);
      return samePair && (!directed || !l.directed || (l.s === a && l.t === b));
    });
    if (duplicate) return null;
    const link: GraphLink = { s: a, t: b, directed };
    this.links.push(link);
    a.deg++; b.deg++;
    return link;
  }

  removeLink(link: GraphLink): void {
    this.links = this.links.filter(l => l !== link);
    link.s.deg--; link.t.deg--;
  }

  removeNode(node: GraphNode): void {
    this.links.filter(l => l.s === node || l.t === node).forEach(l => this.removeLink(l));
    this.nodes = this.nodes.filter(n => n !== node);
    // What was inside it stays, one level up
    for (const n of this.nodes) if (n.parent === node) n.parent = node.parent;
    for (const l of this.links) if (l.parent === node) l.parent = node.parent ?? undefined;
  }

  /** Puts a node inside another one (null = at the top level). Refused when that would put a node inside itself. */
  setParent(node: GraphNode, parent: GraphNode | null): boolean {
    if (node.parent === parent || (parent && isInside(parent, node))) return false;
    node.parent = parent;
    return true;
  }

  addNote(owner: GraphNode, data: NoteData): GraphNote {
    const note: GraphNote = { owner, text: data.text, offset: noteOffset(data) };
    owner.notes.push(note);
    return note;
  }

  removeNote(note: GraphNote): void {
    note.owner.notes = note.owner.notes.filter(n => n !== note);
  }

  neighborsOf(node: GraphNode): Set<GraphNode> {
    const set = new Set([node]);
    for (const l of this.links) {
      if (l.s === node) set.add(l.t);
      if (l.t === node) set.add(l.s);
    }
    return set;
  }
}

export function randomGraphData(n = 40): GraphData {
  const nodes: GraphData['nodes'] = [], links: GraphData['links'] = [];
  for (let i = 0; i < n; i++) {
    nodes.push({ id: i, label: 'N' + i, group: i % 5 });
    if (i > 0) links.push({ source: i, target: Math.floor(Math.random() * i) });
    if (Math.random() < .2 && i > 2) links.push({ source: i, target: Math.floor(Math.random() * i) });
  }
  return { nodes, links };
}
