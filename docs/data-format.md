# Data and text format

[Home](../README.md) · [Guide](guide.md) · [API reference](api.md)

## Data

```json
{ "nodes": [{ "id": 1, "label": "Open door", "kind": "io", "data": { "sound": "creak" },
              "group": 0, "x": 0, "y": 0, "pinned": true }],
  "links": [{ "source": 1, "target": 2, "directed": true, "label": "Yes" }] }
```

- `label` is the node's title (defaults to the id).
- `data` is any JSON object you want to attach to the node. It is deep-copied in and out, so it is never shared with the editor.
- `kind` is a free-form type tag. `FlowChart` draws `start`, `end` (pills), `decision` (diamond) and `io` (parallelogram) with their own shape and colour; anything else is a plain box.
- Link `label` is drawn by `FlowChart` (e.g. Yes / No on decision branches) and kept by `NodeGraph`.
- `waypoints` is an optional array of at least two finite `{ x, y }` points for a manually adjusted flowchart link, in world coordinates and excluding the node centres. Consecutive points must be horizontally or vertically aligned. JSON and `getData()` preserve it; the text format does not. NodeGraph preserves but does not draw it.
- `weight` (optional finite number, on nodes and links) is for traversal algorithms (shortest path, cost...) and is a `NodeGraph` feature: it draws weights (link weights at the middle of the link, node weights under the node), the text format and `getData()` keep it, and `updateNode(id, { weight })` / `weightSelected(weight?)` set it (`null` or empty clears it). `FlowChart` ignores weights: it strips them on load and the setters do nothing. Non-numeric values are dropped on load. The library only stores and shows weights; it doesn't run algorithms.

Update node fields from code with `updateNode(id, { label?, kind?, data? })`; `kind: null` / `data: null` clear them. Selection events include the full node, `data` included.

Text format (`parseText` / `graphToText`):

```
A - B -> C        # chains; "-", "->", "," create links
D                 # lone node
D: Dee            # title
D :: decision     # kind
D = {"hp": 10}    # JSON data
A @ 0,0           # fixed position
A -> B            # arrow from A to B ("A <- B" is B to A)
A -> B | Yes      # link label
A -> B [5]        # link weight (also: A -> B | Yes [5])
A [3]             # node weight
```

In `FlowChart`, `A -> B` and `B -> A` can coexist; any other duplicate link between the same two nodes is ignored. `NodeGraph` is a multigraph: any number of links may join the same two nodes, drawn as separate curves, and a node may link to itself (`A -> A`, drawn as a loop).

## Mermaid and DOT

Export any graph with `graphToMermaid(data)` or `graphToDot(data)` from any entry point. Import flowcharts with `parseMermaid(text)` or `parseDot(text)` from `@n1ppe/nodeflow/flowchart` or `@n1ppe/nodeflow`, then pass the returned `GraphData` to `FlowChart` or its `load` handle. These functions throw on unsupported or invalid input. In the demo's **Data** panel, choose a format and select **Current as mermaid/dot** to export; in Flowchart mode, paste a diagram and select **Apply** to import. **Expand editor** opens a larger editor for the same text and format. **Show data** also displays and copies Mermaid or DOT alongside text and JSON.

The supported subset is deliberately smaller than the full languages:

- **Mermaid:** `flowchart` or `graph` followed by `TB`, `TD`, `BT`, `LR` or `RL`; one statement per line, optionally ending in `;`. Whole-line `%%` comments are accepted. Nodes have alphanumeric/underscore IDs (starting with a letter or underscore, or all digits), optionally followed by `[box]`, `{decision}`, `([terminator])` or `[/input/output/]`. Labels may be quoted; supported Mermaid entities are numeric (`#35;`) or `#quot;`, `#amp;`, `#lt;`, `#gt;`. Links use `-->` or `---`, optionally followed by `|label|`, and can be chained. Subgraphs, directives, styling and other node/link shapes are not supported.
- **DOT:** `graph` or `digraph`, an optional graph ID, node statements, `--` or `->` link statements and chains. IDs can be quoted; quoted strings support `\"`, `\\` and `\n`. `//`, `#` and `/* ... */` comments are accepted. Node attributes are `label` and `shape` (`box`, `rectangle`, `diamond`, `parallelogram`, `oval`, `ellipse`); link attributes are `label` and, in a digraph, `dir=none`. A standalone `rankdir=TB/BT/LR/RL` is accepted. Subgraphs, default attributes, HTML labels and other attributes are not supported.
- FlowChart cannot represent self-links or parallel links other than opposite directed arrows, so import rejects them rather than silently discarding them.

Exports use generated IDs, so original node IDs (including number versus string) are not preserved. Topology, displayed labels, link direction and supported shapes are preserved, but positions, pinned state, waypoints, weights, groups, arbitrary data, custom kinds and styles are not. Mermaid and DOT represent `start` and `end` with the same terminator shape: on import, a terminator with outgoing but no incoming links becomes `start`, one with incoming but no outgoing links becomes `end`, and other terminators become plain process nodes. Undirected links count as both incoming and outgoing. Verify kinds before validation or running a flowchart. Imported direction hints do not control layout; `FlowChart` auto-arranges unpositioned nodes top-to-bottom. JSON remains the lossless format.

```mermaid
flowchart TB
  Begin([Start]) --> Choice{Ready?}
  Choice -->|Yes| Done([Finish])
  Choice -->|No| Input[/Read input/]
```

## Generating graphs with AI

1. Put `GRAPH_FORMAT_PROMPT` (the syntax rules plus an example) in your system prompt.
2. Parse the reply with `loadFromAIText(reply)`. It never throws, and it strips code fences, bullets and `-->` / `=>` / `→` arrows. It returns `{ data, warnings }`.
3. Pass `data` to a graph component. If `warnings` isn't empty (or `validateFlowchart(data)` finds issues), send those messages back to the model and ask it to fix its output.

```ts
import { GRAPH_FORMAT_PROMPT, loadFromAIText } from '@n1ppe/nodeflow/flowchart';
const { data, warnings } = loadFromAIText(modelReply);
```

`parseText(text, warnings?)` also accepts an array, which collects problems instead of throwing on bad JSON.
