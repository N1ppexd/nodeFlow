# Data and text format

[Home](../README.md) · [Guide](guide.md) · [API reference](api.md)

There are three ways to write a graph down:

| Format | Use it for | Keeps everything? |
|---|---|---|
| [JSON (`GraphData`)](#data) | Saving and loading, passing graphs between code | Yes |
| [Text format](#text-format) | Writing graphs by hand, AI output | Most things ([see what](#what-the-text-keeps)) |
| [Mermaid and DOT](#mermaid-and-dot) | Exchanging diagrams with other tools | Only the shape of the graph |

[Generating graphs with AI](#generating-graphs-with-ai) uses the text format.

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

Only `id` (nodes) and `source`/`target` (links) are required.

### Node fields

| Field | Type | Meaning |
|---|---|---|
| `id` | `string \| number` | Unique. Links refer to it. |
| `label` | `string` | The title. Defaults to the id. |
| `kind` | `string` | A type tag, e.g. `decision`. See [Kinds](#kinds). |
| `data` | object | Any JSON of your own. Copied in and out, never shared with the editor. |
| `group` | `number` | Colour group in `NodeGraph`. Default `0`. New nodes take the group of the node they're linked from. |
| `x`, `y` | `number` | Position. `(0, 0)` starts in the middle of the view. |
| `pinned` | `boolean` | Pinned nodes stay put: physics and `arrange` leave them alone. Default: `true` if the node has `x` and `y`. |
| `weight` | `number` | See [Weights](#weights). |
| `notes` | `{ text, dx?, dy? }[]` | Text attached to the node. See [Notes](#notes). |

### Link fields

| Field | Type | Meaning |
|---|---|---|
| `source`, `target` | node id | The two nodes. Links to an id that isn't in `nodes` are dropped. |
| `directed` | `boolean` | Draws an arrow from source to target. Default `false`. |
| `label` | `string` | Text on the link, e.g. Yes / No on a decision branch. |
| `weight` | `number` | See [Weights](#weights). |
| `waypoints` | `{ x, y }[]` | A flowchart route you adjusted by hand. See [Waypoints](#waypoints). |

### Kinds

`kind` is free text. Some values have a meaning:

| Kind | In `FlowChart` | In `NodeGraph` |
|---|---|---|
| `start`, `end` | Pill shape | Just a tag |
| `decision` | Diamond | Just a tag |
| `io` | Parallelogram (input / output) | Just a tag |
| `root` (`ROOT_KIND`) | Plain box | The root that tree layouts start from; a mind map always keeps one |
| anything else | Plain box | Just a tag |

### How the two components differ

| | `NodeGraph` | `FlowChart` |
|---|---|---|
| Nodes without `x`/`y` | Scattered near the centre, then placed by physics | The whole chart is arranged |
| Several links between the same two nodes | Allowed, drawn as separate curves | Only `A -> B` together with `B -> A`; other duplicates are dropped |
| Self-links (`A -> A`) | Allowed, drawn as a loop | Dropped |
| Weights | Drawn | Removed on load |
| Waypoints | Kept, not drawn | Used as the link's route |

### Reading and changing data

- `getData()` returns every field the editor holds. `group`, `x`, `y` and `pinned` are always present; positions are rounded to whole units.
- `updateNode(id, { label, kind, data, weight })` changes only the fields you give. `null` clears `kind`, `data` or `weight`.
- Selection and click events give the full node, `data` included.

### Weights

`weight` is an optional number on nodes and links, for things like shortest path or cost. Only `NodeGraph` uses it:

- It draws link weights in the middle of the link and node weights under the node.
- Set them with `updateNode(id, { weight })` or `weightSelected(weight?)`. `null` or an empty value clears them.
- Non-numeric weights are dropped on load.
- The library stores and shows weights; it doesn't run algorithms on them.

### Notes

A note is a block of text attached to a node, in both components. It moves with its node and is deleted with it.

```json
{ "id": "hotel", "notes": [{ "text": "Near the old town" }, { "text": "Book by May", "dx": 0, "dy": -60 }] }
```

| Field | Type | Meaning |
|---|---|---|
| `text` | `string` | Required. Wrapped automatically; `\n` starts a new line. |
| `dx`, `dy` | `number` | Offset of the note's centre from the node's centre, in world units. Without both, the note sits beside the node, whatever size the node is drawn. |

- Dragging a note sets its offset. Several notes without one stack downwards beside the node.
- `arrange('tree')`, `arrange('radial')` and the flowchart's auto-layout leave room for notes. Physics (and `arrange('force')` or `'circle'`) doesn't.
- Notes aren't part of the graph: they can't be linked, and validation and runs ignore them.
- Anything other than an array of objects with a `text` string throws on load.

### Waypoints

When you drag a flowchart link's route, its bend points are saved in `waypoints`:

- At least two points, in world coordinates, without the node centres.
- Each point must line up horizontally or vertically with the next one; anything else throws on load.
- JSON and `getData()` keep them. The text format doesn't.

See [link routing](api.md#flowchart-features) for how routes are edited.

## Text format

A short line-based format for writing graphs by hand. `parseText` reads it, `graphToText` writes it, and the ref's `loadText` accepts it as well as JSON (text starting with `{` is read as JSON).

```
Start :: start
Ask: Ready?
Ask :: decision
Start -> Ask
Ask -> Go | Yes
Ask -> Start | No
```

### Cheat sheet

| Write | Means |
|---|---|
| `A - B` | Plain link (also `A -- B`, `A <-> B`, `A, B`) |
| `A -> B` | Arrow from A to B |
| `A <- B` | Arrow from B to A |
| `A - B -> C` | Chain: several links on one line |
| `A -> B \| Yes` | Link with a label |
| `A -> B [5]` | Link with a weight (with a label: `A -> B \| Yes [5]`) |
| `D` | A node on its own |
| `D: Dee` | Node title |
| `D :: decision` | Node kind |
| `D = {"hp": 10}` | Node data, as JSON on one line |
| `D [3]` | Node weight |
| `D @ 0,0` | Fixed position (pins the node) |
| `D ~ Some text` | Note attached to the node; repeat the line for more notes |
| `D ~ Some text @ 0,-60` | Note at an offset from the node |
| `# note` | Comment |

### Rules

- One statement per line.
- A name is both the node's id and its title, until a `Name: Title` line sets the title. Ids from text are always strings.
- A label or weight applies to the last link on its line.
- A kind is the rest of the line after `::`, so it can be several words: `Guard :: enemy npc`. `A ::` with nothing after it sets no kind.
- `#` starts a comment, except in a `= {json}` line or a note, which may contain `#`.
- A note is the rest of the line after ` ~ ` (with spaces around it). `\n` in it is a line break and `\\` a backslash.
- A note without an offset whose text ends in `@ x,y` or `@` is written with a trailing ` @`, so it isn't read as one: `A ~ Meet @ 3,4 @`.
- A title may end in `[n]`: `A: Pick [2]` is a title, not a weight.
- A link label that ends in `[n]` is written with a trailing ` []`, so it isn't read as a weight: `A -> B | Pick [2] []`.

### What the text keeps

| Kept | Lost (use JSON for these) |
|---|---|
| Ids, titles, kinds, `data`, notes | Groups |
| Link direction and labels | Waypoints |
| Weights | Positions of unpinned nodes |
| Positions of pinned nodes | Number ids (they come back as strings) |

`graphToText` writes the node lines first (titles, kinds, data, positions, weights, notes), then one line per link, then any node not mentioned yet.

### Errors

| Call | Invalid JSON in `= {json}` | Link missing a node (`A ->`) | Invalid JSON document |
|---|---|---|---|
| `parseText(text)` | Throws | Skipped | |
| `parseText(text, warnings)` | Added to `warnings` | Added to `warnings` | |
| `loadText(text)` | Throws | Skipped | Throws, also when `nodes` or `links` isn't an array |

## Mermaid and DOT

| Function | Exported from | Does |
|---|---|---|
| `graphToMermaid(data)`, `graphToDot(data)` | every entry point | Export any graph. Throws if two nodes share an id or a link points to a missing node. |
| `parseMermaid(text)`, `parseDot(text)` | `@n1ppe/nodeflow/flowchart`, `@n1ppe/nodeflow` | Import a flowchart as `GraphData`. Throws on invalid or unsupported input. |

```mermaid
flowchart TB
  Begin([Start]) --> Choice{Ready?}
  Choice -->|Yes| Done([Finish])
  Choice -->|No| Input[/Read input/]
```

### What import understands

Only a subset of each language, on purpose.

**Mermaid**

| Supported | Not supported |
|---|---|
| A `flowchart` or `graph` header with `TB`, `TD`, `BT`, `LR` or `RL` | Subgraphs |
| One statement per line, optional `;` at the end | Directives (`%%{...}`) |
| Whole-line `%%` comments | Styling |
| Ids of letters, digits and `_` (starting with a letter or `_`, or all digits) | Other node and link shapes |
| Shapes `[box]`, `{decision}`, `([terminator])`, `[/input/output/]` | |
| Quoted labels; entities `#35;`, `#quot;`, `#amp;`, `#lt;`, `#gt;` | |
| Links `-->` and `---`, optional `\|label\|`, chains | |

**DOT**

| Supported | Not supported |
|---|---|
| `graph` or `digraph`, optional graph id | Subgraphs |
| Node statements, `--` and `->` links and chains | Default attributes |
| Quoted ids with `\"`, `\\` and `\n` | HTML labels |
| `//`, `#` and `/* ... */` comments | Other attributes |
| Node attributes `label` and `shape` (`box`, `rectangle`, `diamond`, `parallelogram`, `oval`, `ellipse`) | |
| Link attributes `label`, and `dir=none` in a digraph | |
| A standalone `rankdir=TB/BT/LR/RL` | |

A flowchart can't show self-links, or two links between the same nodes unless they point opposite ways, so import rejects these instead of dropping them.

### Things to know

- **Start and end.** Mermaid and DOT use one terminator shape for both. On import, a terminator with only outgoing links becomes `start`, one with only incoming links becomes `end`, and any other becomes a plain step (undirected links count both ways). Check the kinds before validating or running the flowchart.
- **Layout.** Direction hints (`LR`, `rankdir`, ...) are read but don't change the layout: `FlowChart` arranges unpositioned nodes top to bottom.
- **Round trips lose things.** Export makes new ids, so original ids (and number versus string) are lost. The links, their direction, the displayed labels and the shapes survive. Positions, pins, waypoints, weights, groups, `data`, notes, custom kinds and styles don't. Use JSON to keep everything.

**In the demo:** in the **Data** panel, pick a format and select **Current as mermaid/dot** to export. In Flowchart mode, paste a diagram and select **Apply** to import. **Expand editor** opens a bigger editor for the same text. **Show data** can also show and copy Mermaid or DOT.

## Generating graphs with AI

1. **Prompt.** Put `graphFormatPrompt(type)` in the system prompt, with `type` set to `'graph'`, `'flowchart'` or `'mindmap'`. It explains the text format, plus that type's kinds, rules and an example.
2. **Parse.** Read the reply with `loadFromAIText(reply)`. It returns `{ data, warnings }` and never throws.
3. **Fix.** If `warnings` isn't empty, or `validateFlowchart(data)` finds issues, send the messages back to the model and ask it to fix its output.

```ts
// '@n1ppe/nodeflow/ai' has only these functions and needs no React, e.g. on a server
import { graphFormatPrompt, loadFromAIText } from '@n1ppe/nodeflow/ai';

const systemPrompt = graphFormatPrompt('flowchart');
// ... send systemPrompt and the user's request to your model ...
const { data, warnings } = loadFromAIText(modelReply);
```

| Type | The prompt asks for |
|---|---|
| `'graph'` | Any links; optional free-form kinds; weights allowed |
| `'flowchart'` | Arrows; one `start`, at least one `end`, `decision` with labelled branches, `io`; no weights |
| `'mindmap'` | One `root` node and an undirected tree around it; no other kinds, no weights |

- All three also describe [notes](#notes), so a model can put a longer explanation beside a node instead of in its title.
- Don't know which type the user wants? `GRAPH_FORMAT_PROMPT` (the same as `graphFormatPrompt()`) covers all three.
- Can't import the package? Copy the prompt text from the [guide](guide.md#system-prompts-for-ai).
- `loadFromAIText` accepts the text format or JSON. First, `cleanAIText` removes what models tend to add: code fences, bullet and number markers, and prose arrows (`-->`, `=>`, `==>`, `→` become `->`; `<--`, `←` become `<-`). The text of notes is left as it is.
- Its warnings cover invalid JSON, links missing a node, notes written on a link's line (`A -> B ~ text`), and replies with no nodes.
