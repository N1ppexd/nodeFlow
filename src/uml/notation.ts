import type { LinkLook } from '../canvas/scene.js';
import type { GraphLink, GraphNode } from '../core/types.js';
import type { FlowDirection } from '../routed/layout.js';

/** The UML diagrams drawn as nodes joined by links; each has its own notation for the same kind of graph. */
export type UmlGraphType = 'class' | 'usecase' | 'state' | 'activity';

/** Every type of UML diagram. In a sequence diagram the nodes are lifelines and the links messages, in order. */
export type UmlType = UmlGraphType | 'sequence';

/** The outline a node is drawn with. `class`, `box` and `rounded` list the node's members below its title; `container` is drawn around other nodes. */
export type UmlForm =
  | 'class' | 'box' | 'rounded' | 'ellipse' | 'actor' | 'diamond' | 'merge' | 'start' | 'end' | 'stop' | 'history' | 'bar' | 'container' | 'lane';

interface NodeNotation {
  form: UmlForm;
  /** Shown above the title as «keyword». */
  keyword?: string;
}

interface LinkNotation extends LinkLook {
  /** Shown before the label as «keyword». */
  keyword?: string;
  /** The target comes first in the layout (a superclass above its subclasses). */
  reversed?: boolean;
  /** Links of this kind that end at the same node join there. */
  joined?: boolean;
}

/** What makes one type of UML diagram different from the others. */
export interface UmlNotation {
  /** Node kinds by name, in the order `cycleKind` steps through them; '' is a node without a kind. */
  nodes: Record<string, NodeNotation>;
  /** Link kinds by name; '' is a link without a kind. */
  links: Record<string, LinkNotation>;
  /** Whether new links get arrows. */
  directed: boolean;
  /** Straight lines between nodes instead of horizontal and vertical ones. */
  straight?: boolean;
  direction: FlowDirection;
  layerGap: number;
  nodeGap: number;
}

export const NOTATIONS: Record<UmlGraphType, UmlNotation> = {
  class: {
    nodes: {
      '': { form: 'class' },
      interface: { form: 'class', keyword: 'interface' },
      abstract: { form: 'class', keyword: 'abstract' },
      enum: { form: 'class', keyword: 'enumeration' },
      package: { form: 'container' },
    },
    links: {
      '': {},
      inheritance: { target: 'triangle', reversed: true, joined: true },
      realization: { target: 'triangle', dashed: true, reversed: true, joined: true },
      composition: { source: 'filled-diamond' },
      aggregation: { source: 'diamond' },
      dependency: { target: 'open-arrow', dashed: true },
    },
    directed: true, direction: 'TB', layerGap: 90, nodeGap: 50,
  },
  usecase: {
    nodes: {
      '': { form: 'ellipse' },
      actor: { form: 'actor' },
      system: { form: 'container' },
    },
    links: {
      '': {},
      include: { target: 'open-arrow', dashed: true, keyword: 'include' },
      extend: { target: 'open-arrow', dashed: true, keyword: 'extend', reversed: true },
      inheritance: { target: 'triangle', reversed: true },
    },
    directed: false, straight: true, direction: 'LR', layerGap: 100, nodeGap: 42,
  },
  state: {
    nodes: {
      '': { form: 'rounded' },
      start: { form: 'start' },
      end: { form: 'end' },
      choice: { form: 'diamond' },
      fork: { form: 'bar' },
      join: { form: 'bar' },
      history: { form: 'history' },
      composite: { form: 'container' },
    },
    links: { '': { target: 'open-arrow' } },
    directed: true, direction: 'TB', layerGap: 70, nodeGap: 60,
  },
  activity: {
    nodes: {
      '': { form: 'rounded' },
      start: { form: 'start' },
      end: { form: 'end' },
      flowend: { form: 'stop' },
      decision: { form: 'diamond' },
      merge: { form: 'merge' },
      fork: { form: 'bar' },
      join: { form: 'bar' },
      object: { form: 'box' },
      lane: { form: 'lane' },
    },
    links: { '': { target: 'open-arrow' } },
    directed: true, direction: 'TB', layerGap: 60, nodeGap: 40,
  },
};

/** Sequence diagrams use the same tables for how participants and messages look; their layout has rules of its own. */
export const SEQUENCE: Pick<UmlNotation, 'nodes' | 'links'> = {
  nodes: {
    '': { form: 'box' },
    actor: { form: 'actor' },
    alt: { form: 'container' },
    opt: { form: 'container' },
    loop: { form: 'container' },
    par: { form: 'container' },
    else: { form: 'container' },
  },
  links: {
    '': { target: 'arrow' },
    async: { target: 'open-arrow' },
    reply: { target: 'open-arrow', dashed: true },
  },
};

/** The kinds each type of diagram draws in their own way, e.g. for a menu. Any other kind is drawn like none, with the kind as a «keyword». */
export const UML_KINDS = Object.fromEntries(Object.entries({ ...NOTATIONS, sequence: SEQUENCE }).map(([type, { nodes, links }]) =>
  [type, { nodes: Object.keys(nodes).filter(Boolean), links: Object.keys(links).filter(Boolean) }],
)) as Record<UmlType, { nodes: string[]; links: string[] }>;

// Own keys only: a kind such as `constructor` must not pick up an Object.prototype member
const lookUp = <T extends { keyword?: string }>(table: Record<string, T>, kind = ''): T =>
  (Object.prototype.hasOwnProperty.call(table, kind) ? table[kind] : { ...table[''], keyword: kind });

export const nodeNotation = (notation: Pick<UmlNotation, 'nodes'>, n: Pick<GraphNode, 'kind'>): NodeNotation => lookUp(notation.nodes, n.kind);

/** How a link is drawn: its kind's line and ends, and an arrow at the target of directed links whose kind has nothing there. */
export function linkNotation(notation: Pick<UmlNotation, 'links'>, l: Pick<GraphLink, 'kind' | 'directed'>): LinkNotation {
  const look = lookUp(notation.links, l.kind);
  return look.target || !l.directed ? look : { ...look, target: 'open-arrow' };
}
