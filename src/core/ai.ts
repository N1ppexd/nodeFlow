import { parseText } from './format';
import type { GraphData } from './types';

/** Paste into an AI system prompt so it answers in the text format `loadFromAIText` understands. */
export const GRAPH_FORMAT_PROMPT = `Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: decision      set node kind; one of: start, end, decision, io, process
  A = {"key": 1}     attach JSON data to node A (single line)
Rules: every node must be connected to something; flowcharts need one "start" and at least one "end" node; "decision" nodes need labelled outgoing links.
Example:
  Start :: start
  Check: Is it valid?
  Check :: decision
  Start -> Check
  Check -> Save | Yes
  Check -> Fail | No
  Save :: end
  Fail :: end`;

export interface AIGraphResult {
  data: GraphData;
  /** Problems found; send these back to the AI to let it fix its output. */
  warnings: string[];
}

/** Strips things models tend to add around the format: code fences, bullets, prose arrows. */
export function cleanAIText(text: string): string {
  return text
    .split('\n')
    .filter(l => !/^\s*```/.test(l))
    .map(l => l
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
      .replace(/\s*(?:-{2,}>|={1,2}>|→)\s*/g, ' -> ')
      .replace(/\s*(?:<-{2,}|←)\s*/g, ' <- '))
    .join('\n');
}

/** Cleans and parses AI output (text format or JSON) without ever throwing. */
export function loadFromAIText(text: string): AIGraphResult {
  const warnings: string[] = [];
  const cleaned = cleanAIText(text).trim();
  if (cleaned.startsWith('{')) {
    try {
      const data = JSON.parse(cleaned) as GraphData;
      if (Array.isArray(data.nodes) && Array.isArray(data.links)) return { data, warnings };
      warnings.push('JSON must have "nodes" and "links" arrays');
    } catch (e) {
      warnings.push(`Invalid JSON: ${(e as Error).message}`);
    }
    return { data: { nodes: [], links: [] }, warnings };
  }
  const data = parseText(cleaned, warnings);
  if (!data.nodes.length) warnings.push('No nodes found');
  return { data, warnings };
}
