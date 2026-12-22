import { graphToDot, graphToMermaid, graphToText, parseDot, parseMermaid, type GraphData, type GraphHandle } from '../src';

/** Formats the Show data preview can display. */
export const DATA_FORMATS = ['text', 'json', 'mermaid', 'dot'] as const;
export type DataFormat = typeof DATA_FORMATS[number];

/** Formats the Data panel's input field reads and writes; 'text' also accepts JSON. */
export const DEFINITION_FORMATS = ['text', 'mermaid', 'dot'] as const;
export type DefinitionFormat = typeof DEFINITION_FORMATS[number];

const EXPORT: Record<DataFormat, (data: GraphData) => string> = {
  text: graphToText,
  json: data => JSON.stringify(data, null, 2),
  mermaid: graphToMermaid,
  dot: graphToDot,
};

/** Writes the graph in the given format; `sequence` = it is a sequence diagram, whose nodes have an order. Throws when Mermaid/DOT cannot represent it. */
export const exportGraph = (format: DataFormat, data: GraphData, sequence = false): string =>
  (format === 'text' ? graphToText(data, { nodeOrder: sequence }) : EXPORT[format](data));

/** Only flowcharts can import diagrams; every mode reads text and JSON. */
export const canImport = (format: DefinitionFormat, flowchart: boolean): boolean => format === 'text' || flowchart;

/** Loads a definition into the graph: text and JSON through `loadText` (so the handle's own load behaviour applies), diagrams parsed first. */
export function importGraph(handle: GraphHandle, format: DefinitionFormat, text: string): void {
  if (format === 'text') handle.loadText(text);
  else handle.load(format === 'mermaid' ? parseMermaid(text) : parseDot(text));
}
