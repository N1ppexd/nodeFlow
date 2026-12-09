# Data and text format

[Home](../README.md) · [Guide](guide.md) · [API reference](api.md)

- [Data](#data): the `GraphData` JSON both components use
- [Text format](#text-format): a compact way to write graphs by hand
- [Mermaid and DOT](#mermaid-and-dot): diagram export and import
- [Generating graphs with AI](#generating-graphs-with-ai)

## Data

Both components take and return the same `GraphData`: a list of nodes and a list of links between their ids.

```json
{
  "nodes": [
    { "id": 1, "label": "Open door", "kind": "io", "data": { "sound": "creak" }, "x": 0, "y": 0 },
    { "id": 2, "label": "Enter room", "group": 1 }
  ],
  "links": [
    { "source": 1, "target": 2, "directed": true, "label": "Opened" }
  ]
}
```

### Node fields

| Field | Type | Meaning |
|---|---|---|
| `id` | `string \| number` | Unique; links refer to it. |
| `label` | `string` | The node's title. Defaults to the id. |
| `kind` | `string` | A free-form type tag. `FlowChart` draws `start`, `end` (pills), `decision` (diamond) and `io` (parallelogram) with their own shape and colour; anything else is a plain box. `NodeGraph` uses `root` (`ROOT_KIND`) for the tree root. |
| `data` | object | Any JSON you want to attach to the node. It is deep-copied in and out, so it is never shared with the editor. |
| `group` | `number` | Colour group in `NodeGraph` (default `0`). New nodes linked from a node take its group. |
| `x`, `y` | `number` | Position in world units; `(0, 0)` starts in the middle of the view. |
| `pinned` | `boolean` | A pinned node stays where it is: physics and `arrange` leave it alone. Defaults to `true` when the node has `x` and `y`, else `false`. |
| `weight` | `number` | See [Weights](#weights). |

### Link fields

| Field | Type | Meaning |
|---|---|---|
| `source`, `target` | node id | The nodes the link joins. Links to an id that isn't in `nodes` are dropped on load. |
| `directed` | `boolean` | Draws an arrow from source to target. Default `false`. |
| `label` | `string` | Text on the link, drawn by `FlowChart` (e.g. Yes / No on decision branches) and kept by `NodeGraph`. |
| `weight` | `number` | See [Weights](#weights). |
| `waypoints` | `{ x, y }[]` | A manually adjusted flowchart route (see [link routing](api.md#flowchart-features)). At least two finite points in world coordinates, excluding the node centres; consecutive points must be horizontally or vertically aligned, otherwise loading throws. JSON and `getData()` keep it, the text format does not. `NodeGraph` keeps but doesn't draw it. |

### Loading and reading back

- **Positions**: `NodeGraph` scatters nodes without a position near the centre and lets physics place them. `FlowChart` arranges the whole chart if any node has no position.
- **Duplicate links**: `NodeGraph` is a multigraph: any number of links may join the same two nodes, drawn as separate curves, and a node may link to itself (`A -> A`, drawn as a loop). In `FlowChart`, `A -> B` and `B -> A` can coexist, but any other duplicate between the same two nodes, and any self-link, is dropped.
- **`getData()`** returns every field the editor holds: `group`, `x`, `y` (rounded to whole units) and `pinned` are always present.
- **Changing nodes from code**: `updateNode(id, { label, kind, data, weight })` changes the given fields; `null` clears `kind`, `data` or `weight`. Selection and click events include the full node, `data` included.

### Weights

`weight` (an optional finite number, on nodes and links) is for traversal algorithms such as shortest path or cost. It is a `NodeGraph` feature:

- `NodeGraph` draws link weights at the middle of the link and node weights under the node.
- The text format and `getData()` keep them. Set them with `updateNode(id, { weight })` or `weightSelected(weight?)`; `null` or empty clears them. Non-numeric values are dropped on load.
- `FlowChart` ignores weights: it strips them on load and the setters do nothing.
- The library only stores and shows weights; it doesn't run algorithms.

## Text format

A line-based format for writing graphs by hand, read by `parseText` and written by `graphToText`. The ref's `loadText` accepts it as well as JSON (`parseDefinition` decides which by whether the text starts with `{`).

```
A - B -> C        # a chain: A to B plain, B to C with an arrow
D                 # a node on its own
D: Dee            # title
D :: decision     # kind (the rest of the line, so "D :: enemy npc" works)
D = {"hp": 10}    # JSON data
A @ 0,0           # fixed position (pins the node)
A -> B            # arrow from A to B ("A <- B" is B to A)
A -> B | Yes      # link label
A -> B [5]        # link weight (also: A -> B | Yes [5])
A [3]             # node weight
```

- **One statement per line**; `#` starts a comment, except on `= {json}` lines, whose JSON may contain `#`.
- **Nodes** are created from the names you use, and the name is both the id and the title until a `Name: Title` line changes the title. Ids read from text are always strings.
- **Links**: `->` draws an arrow and `<-` one the other way; `-`, `--`, `<->` and `,` make plain links. A line may chain several links (`A - B - C`).
- **Labels and weights** after `|` or in `[n]` apply to the last link on the line.
- **Titles** keep a trailing `[n]`: `A: Pick [2]` is a title, not a weight. A link label that itself ends in `[n]` is written with a trailing ` []` (`A -> B | Pick [2] []`) so it isn't read as a weight.
- **Kinds** are the rest of the line after `::`, so they may be several words (`Guard :: enemy npc`); spaces at the ends are dropped, and `A ::` with nothing after it sets no kind.

### What the text keeps

| Kept | Not kept (use JSON for these) |
|---|---|
| Ids, titles, kinds, `data`, link direction and labels, weights, positions of pinned nodes | Groups, positions of unpinned nodes, `waypoints`, number ids (they come back as strings) |

`graphToText` writes node lines first (titles, kinds, data, positions, weights), then one line per link, then any node that isn't mentioned otherwise.

### Errors

`parseText(text)` throws on invalid JSON in a `= {json}` line and skips links that are missing a node (`A ->`). Pass an array, `parseText(text, warnings)`, to collect both problems as messages instead of throwing. `loadText` throws on invalid JSON (in a `= {json}` line or a JSON document) and on JSON without `nodes` and `links` arrays.

## Mermaid and DOT

| Function | Exported from | Does |
|---|---|---|
| `graphToMermaid(data)`, `graphToDot(data)` | every entry point | Export any graph. Throws if two nodes share an id or a link refers to a missing node. |
| `parseMermaid(text)`, `parseDot(text)` | `@n1ppe/nodeflow/flowchart`, `@n1ppe/nodeflow` | Import a flowchart. Returns `GraphData` for `FlowChart` or its `load` handle; throws on unsupported or invalid input. |

The supported subset is deliberately smaller than the full languages:

- **Mermaid**:
  - A `flowchart` or `graph` header followed by `TB`, `TD`, `BT`, `LR` or `RL`; one statement per line, optionally ending in `;`. Whole-line `%%` comments are accepted.
  - Nodes have alphanumeric/underscore IDs (starting with a letter or underscore, or all digits), optionally followed by `[box]`, `{decision}`, `([terminator])` or `[/input/output/]`.
  - Labels may be quoted; supported entities are numeric (`#35;`) or `#quot;`, `#amp;`, `#lt;`, `#gt;`.
  - Links use `-->` or `---`, optionally followed by `|label|`, and can be chained.
  - Not supported: subgraphs, directives (`%%{...}`), styling and other node or link shapes.
- **DOT**:
  - `graph` or `digraph`, an optional graph ID, node statements, and `--` or `->` link statements and chains.
  - IDs can be quoted; quoted strings support `\"`, `\\` and `\n`. `//`, `#` and `/* ... */` comments are accepted.
  - Node attributes: `label` and `shape` (`box`, `rectangle`, `diamond`, `parallelogram`, `oval`, `ellipse`). Link attributes: `label` and, in a digraph, `dir=none`. A standalone `rankdir=TB/BT/LR/RL` is accepted.
  - Not supported: subgraphs, default attributes, HTML labels and other attributes.
- `FlowChart` cannot represent self-links or parallel links other than opposite directed arrows, so import rejects them rather than silently dropping them.

**What survives a round trip.** Exports use generated IDs, so original node IDs (including number versus string) are not preserved. Topology, displayed labels, link direction and the supported shapes are preserved; positions, pinned state, waypoints, weights, groups, `data`, custom kinds and styles are not. JSON remains the lossless format.

**Start and end.** Mermaid and DOT draw `start` and `end` with the same terminator shape. On import, a terminator with outgoing but no incoming links becomes `start`, one with incoming but no outgoing links becomes `end`, and other terminators become plain process nodes (undirected links count as both incoming and outgoing). Check the kinds before validating or running a flowchart.

**Layout.** Imported direction hints (`LR`, `rankdir`, ...) don't control the layout: `FlowChart` arranges unpositioned nodes top to bottom.

```mermaid
flowchart TB
  Begin([Start]) --> Choice{Ready?}
  Choice -->|Yes| Done([Finish])
  Choice -->|No| Input[/Read input/]
```

**In the demo**: in the **Data** panel, choose a format and select **Current as mermaid/dot** to export; in Flowchart mode, paste a diagram and select **Apply** to import. **Expand editor** opens a larger editor for the same text and format. **Show data** also displays and copies Mermaid or DOT alongside text and JSON.

## Generating graphs with AI

1. Put `GRAPH_FORMAT_PROMPT` (the syntax rules plus an example) in your system prompt.
2. Parse the reply with `loadFromAIText(reply)`. It returns `{ data, warnings }` and never throws.
3. Pass `data` to a graph component. If `warnings` isn't empty (or `validateFlowchart(data)` finds issues), send those messages back to the model and ask it to fix its output.

```ts
import { GRAPH_FORMAT_PROMPT, loadFromAIText } from '@n1ppe/nodeflow/flowchart';
const { data, warnings } = loadFromAIText(modelReply);
```

`loadFromAIText` accepts the text format or JSON. Before parsing, `cleanAIText` removes what models tend to add: code fence lines, bullet and numbered-list markers, and prose arrows (`-->`, `=>`, `==>`, `→` become `->`; `<--`, `←` become `<-`). Warnings cover invalid JSON, links missing a node, and a reply with no nodes.
