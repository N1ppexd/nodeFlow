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

Every component takes and returns the same `GraphData`: a list of nodes and a list of links between their ids.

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
| `kind` | `string` | A type tag, e.g. `decision` or `interface`. See [Kinds](#kinds). |
| `members` | `string[]` | Lines below the title in [UML diagrams](#uml-diagrams): attributes, operations, enum values, state actions. |
| `parent` | node id | The container this node is drawn inside, in [UML diagrams](#uml-diagrams). |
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
| `directed` | `boolean` | Draws an arrow from source to target. Default: `true` in `FlowChart`, `false` in the others. |
| `label` | `string` | Text on the link, e.g. Yes / No on a decision branch. |
| `kind` | `string` | A type tag, e.g. `inheritance`. Drawn by [UML diagrams](#uml-diagrams). |
| `sourceLabel`, `targetLabel` | `string` | Texts at the two ends, e.g. the multiplicities `1` and `0..*`. Drawn by [UML diagrams](#uml-diagrams). |
| `parent` | node id | The fragment a message is in, in a [sequence diagram](#sequence-diagrams). |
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

UML diagrams have [kinds of their own](#uml-diagrams), for nodes and for links.

### How the components differ

| | `NodeGraph` | `FlowChart` | UML diagrams |
|---|---|---|---|
| Nodes without `x`/`y` | Scattered near the centre, then placed by physics | The whole chart is arranged | The whole diagram is arranged (`SequenceDiagram` ignores positions) |
| Several links between the same two nodes | Allowed, drawn as separate curves | Only `A -> B` together with `B -> A`; other duplicates are dropped | Allowed, drawn side by side |
| Self-links (`A -> A`) | Allowed, drawn as a loop | Dropped | Allowed, drawn as a loop |
| Links that don't mention `directed` | No arrow | Arrow | No arrow, unless the link's kind has one |
| Links without an arrow in `getData()` | `directed` left out | `directed: false` | `directed` left out |
| Weights | Drawn | Removed on load | Removed on load |
| Waypoints | Kept, not drawn | Used as the link's route | Used as the link's route (not in use case and sequence diagrams) |
| `members`, `parent`, link kinds and end texts | Kept, not drawn | Kept, not drawn | Drawn |

### Reading and changing data

- `getData()` returns every field the editor holds. `group`, `x`, `y` and `pinned` are always present; positions are rounded to whole units.
- `updateNode(id, { label, kind, data, weight, members, parent })` changes only the fields you give. `null` clears all but `label`.
- `updateSelectedEdge({ label, kind, sourceLabel, targetLabel, directed })` does the same for the selected link.
- Selection and click events give the full node, `data` included.

### Weights

`weight` is an optional number on nodes and links, for things like shortest path or cost. Only `NodeGraph` uses it:

- It draws link weights in the middle of the link and node weights under the node.
- Set them with `updateNode(id, { weight })` or `weightSelected(weight?)`. `null` or an empty value clears them.
- Non-numeric weights are dropped on load.
- The library stores and shows weights; it doesn't run algorithms on them.

### Notes

A note is a block of text attached to a node, in every component. It moves with its node and is deleted with it.

```json
{ "id": "hotel", "notes": [{ "text": "Near the old town" }, { "text": "Book by May", "dx": 0, "dy": -60 }] }
```

| Field | Type | Meaning |
|---|---|---|
| `text` | `string` | Required. Wrapped automatically; `\n` starts a new line. |
| `dx`, `dy` | `number` | Offset of the note's centre from the node's centre, in world units. Without both, the note sits beside the node, whatever size the node is drawn (below it in sequence diagrams and in UML diagrams that run left to right). |

- Dragging a note sets its offset. Several notes without one stack downwards beside the node.
- `arrange('tree')`, `arrange('radial')` and the auto-layout of flowcharts and UML diagrams leave room for notes, and UML containers include the notes of what is in them. Physics (and `arrange('force')` or `'circle'`) doesn't.
- Notes aren't part of the graph: they can't be linked, and validation and runs ignore them.
- Anything other than an array of objects with a `text` string throws on load.

### Waypoints

When you drag the route of a link in a flowchart or UML diagram, its bend points are saved in `waypoints`:

- At least two points, in world coordinates, without the node centres.
- Each point must line up horizontally or vertically with the next one; anything else throws on load.
- JSON and `getData()` keep them. The text format doesn't.

See [link routing](api.md#flowchart-features) for how routes are edited.

## UML diagrams

A UML diagram is the same graph with four more things: `members` below a node's title, containers (`parent`), and `kind` and end texts on links. In the text format:

```
Order | -id: int
Order | +total(): Money
Shop { Order, OrderLine }
Order - OrderLine :: composition "1" "1..*" | contains
```

Kinds that aren't in the tables below are drawn like no kind, with the kind as a «keyword». `UML_KINDS` lists them in code.

### Node kinds

| Diagram | No kind | Kinds |
|---|---|---|
| Class | Class | `interface`, `abstract`, `enum`; `package` (container) |
| Use case | Use case (ellipse) | `actor`; `system` (container) |
| State | State | `start`, `end`, `choice`, `fork`, `join`, `history`; `composite` (container) |
| Activity | Action | `start`, `end`, `flowend`, `decision`, `merge`, `fork`, `join`, `object`; `lane` (swimlane) |
| Sequence | Participant (box) | `actor`; `alt`, `opt`, `loop`, `par`, `else` ([fragments](#sequence-diagrams)) |

### Link kinds

| Diagram | Kind | Drawn as | Source → target |
|---|---|---|---|
| Class | none | Line, with an open arrow if directed | Association |
| | `inheritance` | Hollow triangle at the target | Subclass → superclass |
| | `realization` | Dashed, hollow triangle at the target | Class → interface |
| | `composition` | Filled diamond at the source, with an arrow if directed | Whole → part |
| | `aggregation` | Hollow diamond at the source, with an arrow if directed | Whole → part |
| | `dependency` | Dashed, open arrow | User → used |
| Use case | none | Line, with an open arrow if directed | Actor – use case |
| | `include`, `extend` | Dashed, open arrow, «keyword» | Base → included; extension → base |
| | `inheritance` | Hollow triangle at the target | Special → general |
| State, activity | none | Open arrow | Transition, control flow |
| Sequence | none | Filled arrow | Call that waits for an answer |
| | `async` | Open arrow | Message nobody waits for |
| | `reply` | Dashed, open arrow | Answer to a call |

### Members

- One text per line, drawn as written. In a class, members with parentheses are operations and go in their own compartment below the attributes.
- Classes, states, actions and objects show them, and so do containers (e.g. the `entry /` actions of a composite state).

### Containers

- Every node with something inside is a container; the container kinds are also drawn as one when empty.
- A container has no size of its own: it always fits its contents, with their notes and loops. Its `x` and `y` follow from that.
- Deleting a container keeps what was in it, one level up. A `parent` that is missing, or would put a node inside itself, is ignored.
- Swimlanes stand side by side in the order of their `x`, equally tall. They are always columns.

### Sequence diagrams

- **Order is everything.** `nodes` are the participants from left to right and `links` the messages from top to bottom. `x`, `y` and waypoints are ignored.
- **Fragments** are nodes with a fragment kind; their title is the condition. Messages belong to one through their `parent`. An `else` inside an `alt` or `par` starts its next branch.
- Messages of a fragment are kept together, and a fragment without messages is dropped.
- The bars that show who is busy follow from calls and their replies; there is nothing to store for them.

```json
{
  "nodes": [{ "id": "A" }, { "id": "B" }, { "id": "Retry", "kind": "loop", "label": "until paid" }],
  "links": [{ "source": "A", "target": "B", "label": "charge()", "parent": "Retry" }]
}
```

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
| `A - B` | Plain link, without an arrow (also `A -- B`, `A <-> B`, `A, B`) |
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
| `D \| +name: string` | [Member](#members) of the node; repeat the line for more |
| `D { E, F }` | E and F are inside D ([containers](#containers)) |
| `D {` … `}` | Block: links between these lines are inside D, and so are nodes first mentioned there or on a line of their own |
| `A -> B :: composition` | Link kind (with a label: `A -> B :: composition \| has`) |
| `A -> B :: composition "1" "0..*"` | Link with texts at its ends, in the order the nodes are written; `""` for none. The kind may be left out: `A -> B :: "1" "0..*"` |
| `# note` | Comment |

### Rules

- One statement per line.
- A name is both the node's id and its title, until a `Name: Title` line sets the title. Ids from text are always strings.
- A label, weight, kind or pair of end texts applies to the last link on its line.
- A kind is the rest of the line after `::`, so it can be several words: `Guard :: enemy npc`. `A ::` with nothing after it sets no kind.
- `#` starts a comment, except in a `= {json}` line, a note, a member or the quoted end texts of a link, which may contain `#`.
- A member is the rest of the line after `|`, when a single node comes before it. After a link, `|` starts the label.
- A link's kind can't contain `"`, `|` or `#`. In a quoted end text, `\"` is a quote.
- The braces of `D { E, F }` stand apart from the names, so `Greet {name}` is still a node.
- A note is the rest of the line after ` ~ ` (with spaces around it). `\n` in it is a line break and `\\` a backslash.
- A note without an offset whose text ends in `@ x,y` or `@` is written with a trailing ` @`, so it isn't read as one: `A ~ Meet @ 3,4 @`.
- A title may end in `[n]`: `A: Pick [2]` is a title, not a weight.
- A link label that ends in `[n]` is written with a trailing ` []`, so it isn't read as a weight: `A -> B | Pick [2] []`.

### What the text keeps

| Kept | Lost (use JSON for these) |
|---|---|
| Ids, titles, kinds, `data`, notes, members, containers | Groups |
| Link direction, labels, kinds, end texts and fragments | Waypoints |
| Weights | Positions of unpinned nodes |
| Positions of pinned nodes | Number ids (they come back as strings) |
| | The order of the nodes, unless you ask for it: `graphToText(data, { nodeOrder: true })`. Sequence diagrams need it, and their `toText()` does this. |

`graphToText` writes the node lines first (titles, kinds, data, positions, weights, members, notes), then containers, then one line per link (in blocks where links are inside a node), then any node not mentioned yet.

### Errors

| Call | Invalid JSON in `= {json}` | Link missing a node (`A ->`) | Invalid JSON document |
|---|---|---|---|
| `parseText(text)` | Throws | Skipped | |
| `parseText(text, warnings)` | Added to `warnings` | Added to `warnings` | |
| `loadText(text)` | Throws | Skipped | Throws, also when `nodes` or `links` isn't an array |

`warnings` also reports a single end text (they come in pairs) and blocks that aren't closed.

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
- **Round trips lose things.** Export makes new ids, so original ids (and number versus string) are lost. The links, their direction, the displayed labels and the shapes survive. Positions, pins, waypoints, weights, groups, `data`, notes, custom kinds and styles don't. UML diagrams are exported as plain flowcharts, without members, containers, link kinds and end texts. Use JSON to keep everything.

**In the demo:** in the **Data** panel, pick a format and select **Current as mermaid/dot** to export. In Flowchart mode, paste a diagram and select **Apply** to import. **Expand editor** opens a bigger editor for the same text. **Show data** can also show and copy Mermaid or DOT.

## Generating graphs with AI

1. **Prompt.** Put `graphFormatPrompt(type)` in the system prompt, with `type` set to one of the types in the table below. It explains the text format, plus that type's kinds, rules and an example.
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
| `'class'`, `'usecase'`, `'state'`, `'activity'`, `'sequence'` | The [UML diagram](#uml-diagrams) with its own kinds, members, containers or fragments; no weights |

- All of them also describe [notes](#notes), so a model can put a longer explanation beside a node instead of in its title.
- Don't know which type the user wants? `GRAPH_FORMAT_PROMPT` (the same as `graphFormatPrompt()`) covers all of them, which makes it several times longer than a single type's.
- Can't import the package? Copy the prompt text from the [guide](guide.md#system-prompts-for-ai).
- `loadFromAIText` accepts the text format or JSON. First, `cleanAIText` removes what models tend to add: code fences, bullet and number markers, and prose arrows (`-->`, `=>`, `==>`, `→` become `->`; `<--`, `←` become `<-`). The text of notes and members is left as it is.
- Its warnings cover invalid JSON, links missing a node, notes written on a link's line (`A -> B ~ text`), and replies with no nodes.
