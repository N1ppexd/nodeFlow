import { isNoteLine, parseDefinition, parseText } from './format.js';
import { ROOT_KIND, type GraphData } from './types.js';

/** The kind of graph an AI prompt asks for: a free-form node graph, a flowchart or a mind map. */
export type AIGraphType = 'graph' | 'flowchart' | 'mindmap';

const SYNTAX = `Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \\n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.`;

const TYPES: Record<AIGraphType, { name: string; rules: string; example: string }> = {
  graph: {
    name: 'Node graph',
    rules: `Use directed (->) or undirected (-) links as fits the description.
Kinds are optional, free-form tags (e.g. "A :: enemy npc"); only "${ROOT_KIND}" means something: it marks the root a tree layout starts from.
Weights are allowed: "A -> B [5]" weights a link, a line "A [3]" weights a node.`,
    example: `  Town - Forest [4]
  Town - Mine [7]
  Forest - Cave [2]
  Mine - Cave [3]
  Town :: settlement
  Cave = {"loot": "gold"}
  Mine ~ Closed at night, so travel by day`,
  },
  flowchart: {
    name: 'Flowchart',
    rules: `Use directed links (->).
Kinds: "start" (exactly one), "end" (at least one), "decision" (a question; its outgoing links need labels such as Yes/No), "io" (input or output). Leave the kind out for ordinary steps (drawn as process boxes).
No weights.`,
    example: `  Start :: start
  Check: Is it valid?
  Check :: decision
  Start -> Check
  Check -> Save | Yes
  Check -> Ask | No
  Ask: Ask again
  Ask :: io
  Ask -> Check
  Ask ~ Say which field was wrong
  Save :: end`,
  },
  mindmap: {
    name: 'Mind map',
    rules: `Exactly one node has kind "${ROOT_KIND}": the central topic. Every other node is connected as a tree outward from it with undirected links (-), one parent per node.
No other kinds and no weights.`,
    example: `  Trip :: ${ROOT_KIND}
  Trip - Flights
  Trip - Packing
  Flights - Book outbound
  Flights - Book return
  Packing - Passport
  Passport ~ Must be valid for six months after the trip`,
  },
};

/**
 * Prompt for an AI system prompt so it answers in the text format `loadFromAIText` understands.
 * With a graph type it describes only that type's kinds, rules and example; without one, all three.
 */
export function graphFormatPrompt(type?: AIGraphType): string {
  if (type) {
    const t = TYPES[type];
    return `${SYNTAX}\n\nCreate a ${t.name.toLowerCase()}.\n${t.rules}\nExample:\n${t.example}`;
  }
  const sections = Object.values(TYPES).map(t => `${t.name}:\n${t.rules}\nExample:\n${t.example}`);
  return `${SYNTAX}\n\nFollow the rules for the kind of graph asked for.\n\n${sections.join('\n\n')}`;
}

/** `graphFormatPrompt()`: the format plus the kinds, rules and an example for every graph type. */
export const GRAPH_FORMAT_PROMPT = graphFormatPrompt();

export interface AIGraphResult {
  data: GraphData;
  /** Problems found; send these back to the AI to let it fix its output. */
  warnings: string[];
}

/** Strips things models tend to add around the format: code fences, bullets, prose arrows (except in the text of notes). */
export function cleanAIText(text: string): string {
  return text
    .split('\n')
    .filter(l => !/^\s*```/.test(l))
    .map(l => {
      const line = l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');
      const links = line
        .replace(/\s*(?:-{2,}>|={1,2}>|→)\s*/g, ' -> ')
        .replace(/\s*(?:<-{2,}|←)\s*/g, ' <- ');
      return isNoteLine(links) ? line : links;
    })
    .join('\n');
}

/** Cleans and parses AI output (text format or JSON) without ever throwing. */
export function loadFromAIText(text: string): AIGraphResult {
  const warnings: string[] = [];
  const cleaned = cleanAIText(text).trim();
  if (cleaned.startsWith('{')) {
    try {
      return { data: parseDefinition(cleaned), warnings };
    } catch (e) {
      const message = (e as Error).message;
      warnings.push(e instanceof SyntaxError ? `Invalid JSON: ${message}` : message);
    }
    return { data: { nodes: [], links: [] }, warnings };
  }
  const data = parseText(cleaned, warnings);
  if (!data.nodes.length) warnings.push('No nodes found');
  return { data, warnings };
}
