// Framework-free entry point for the AI text format, so servers can build the same prompt without React.
export { GRAPH_FORMAT_PROMPT, cleanAIText, graphFormatPrompt, loadFromAIText } from './core/ai.js';
export type { AIGraphResult, AIGraphType } from './core/ai.js';
