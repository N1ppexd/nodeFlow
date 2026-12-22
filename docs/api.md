# API reference

[Home](../README.md) · [Guide](guide.md) · [Data and text format](data-format.md)

- [Entry points](#entry-points)
- [React components](#react-components): [shared props](#props-shared-by-all), [NodeGraph props](#nodegraph-props), [FlowChart props](#flowchart-props), [UML diagram props](#uml-diagram-props), [ref handle](#ref-handle)
- [Flowchart features](#flowchart-features): routing, auto-layout, [validation](#validation), [run mode](#run-mode)
- [UML diagrams](#uml-diagrams): layout, containers, links, [sequence diagrams](#sequence-diagrams)
- [Mermaid and DOT](#mermaid-and-dot)
- [Using several in one app](#using-several-in-one-app)
- [Without the React components](#without-the-react-components): mounting, events, [input from other platforms](#input-from-other-platforms), [drawing elsewhere](#drawing-elsewhere)
- [All exports](#all-exports)

## Entry points

| Import from | Contains |
|---|---|
| `@n1ppe/nodeflow/graph` | `NodeGraph`, `mountNodeGraph`, `ForceEditor`, forces, and the shared data/format API |
| `@n1ppe/nodeflow/flowchart` | `FlowChart`, `mountFlowchart`, `FlowEditor`, layout, validation, run mode, diagram import, and the shared data/format API |
| `@n1ppe/nodeflow/uml` | `ClassDiagram`, `UseCaseDiagram`, `StateDiagram`, `ActivityDiagram`, `SequenceDiagram`, `mountUml`, `mountSequence`, their editors, and the shared data/format API |
| `@n1ppe/nodeflow/ai` | `graphFormatPrompt`, `GRAPH_FORMAT_PROMPT`, `loadFromAIText`, `cleanAIText` only, without React: for servers that call the AI |
| `@n1ppe/nodeflow` | everything |

Each dedicated entry only bundles its own flavour: the flowchart and UML builds have no physics code, the force build has no layered layout or link routing, and the flowchart build has no UML code. `react` and `react-dom` are required peer dependencies for every entry except `./ai`, which imports no React.

## React components

```tsx
import { NodeGraph, type NodeGraphHandle } from '@n1ppe/nodeflow/graph';
import { FlowChart, type FlowChartHandle } from '@n1ppe/nodeflow/flowchart';
import { ClassDiagram, type UmlDiagramHandle } from '@n1ppe/nodeflow/uml';

<div style={{ height: 600 }}>
  <NodeGraph
    ref={ref}
    data={{ nodes: [{ id: 'a' }, { id: 'b' }], links: [{ source: 'a', target: 'b' }] }}
    forces={{ repel: 900, linkDistance: 90 }}
    onChange={graph => save(graph)}
    onSelectionChange={sel => console.log(sel)}
  />
</div>
```

The components fill their parent, so give the parent a height. Every prop is optional, and callbacks are opt-in: the library never shows UI of its own (no popups or menus); it only reports what happened.

### Props shared by all

| Prop | Type | Default | What it does |
|---|---|---|---|
| `data` | `GraphData` | | The graph to show. Reloads (layout restarts) when the object identity changes; passing back the graph from `onChange` does not reset the layout. Nodes with `x`/`y` are pinned unless `pinned` is set. `NodeGraph` scatters nodes without a position near the centre and lets physics place them; `FlowChart` and the UML diagrams arrange everything if any node has no position (`SequenceDiagram` always does). |
| `directed` | `boolean` | `false` (`NodeGraph`, `UseCaseDiagram`), `true` (others) | New links drawn in the editor get arrows. Per link: `directed: true` or `false` in the data; `FlowChart` also gives arrows to links that don't mention it. |
| `linkStyle` | `{ color?, width?, dashed? }` | thin translucent white | Link colour (CSS), thickness in world units (default 1) and dashing. Selected and highlighted links keep their own colours. |
| `theme` | `'dark' \| 'light' \| Theme` | `'dark'` | Colours of everything on the canvas, and the wrapper's background. See [Themes](#themes). |
| `readOnly` | `boolean` | `false` | Disables adding, removing and renaming, link drawing and link-route editing. Dragging nodes and notes still works, but doesn't move nodes between UML containers. |
| `tool` | `'move' \| 'link' \| 'select'` | `'move'` | What dragging does, for touch screens that have no modifier keys. `'link'` draws a link from the pressed node to the one released on; `'select'` box-selects on empty space and toggles tapped nodes (dragging a node still moves it). Shift (link), Ctrl/Cmd (select) and Alt (move one node) override it per gesture. |
| `onChange` | `(data, { kind }) => void` | | Called once per action that changed the graph, with the full `GraphData`. See [`onChange` kinds](#onchange-kinds) below. |
| `onSelectionChange` | `(selection) => void` | | `{ node, link, note, nodes }` of the current selection; `note` is `{ node, index, text, dx?, dy? }` (its node's id and its place in that node's `notes`), and `nodes` lists every selected node (Ctrl+click, Ctrl+drag box select, Ctrl+A; Esc clears; Delete removes them all). Not called again when the selected node is clicked again; use `onNodeClick` for clicks. |
| `onNodeClick` | `(node, { x, y }) => void` | | A node was clicked (not dragged). `node` includes `data`; `x`/`y` are pixels from the graph's top-left, handy for placing a popup. The demo shows its data popup this way. |
| `onNoteEdit` | `(note, rect) => void` | | A [note](data-format.md#notes)'s text should be edited: double-click, F2, N or `editSelectedNote()`. `rect` (`{ x, y, width, height, scale }`) is where the note is drawn, in pixels from the graph's top-left; put a text field there and save with `updateNote(note.node, note.index, { text })`. Without this prop, the browser's prompt asks for the text. The demo does this in [`NoteEditor.tsx`](../demo/components/NoteEditor.tsx). |
| `onContextMenu` | `(info) => void` | | Right-click or touch long press: `{ node, link, note, x, y, world }`, with the selection updated to what is under the pointer. The browser menu is suppressed only while this is set. Pair it with the handle's `addNodeAt(world)` and `selectAll()`. |
| `className`, `style` | | | Applied to the wrapper `div` around the canvas (default background: the theme's `background`). |

<a id="onchange-kinds"></a>**`onChange` kinds.** `kind` is `'edit'` for structure and metadata (nodes, links, labels, kinds, data, weights, members, containers, direction, notes, root, the order of messages) and `'layout'` for positions, note offsets, link routes and pins (drag end, arrange/auto-layout, segment and endpoint drags, refresh route, pin). A drag reports once, when it ends. Undo and redo are reported too, with the kind of the change they revert. It is not called on `data` reloads or for physics movement. To save everything, ignore `kind`; to count edits, skip `'layout'`.

### Undo and redo

Every change reported to `onChange`, edit or layout, is one undo step. On the canvas, Ctrl+Z (Cmd+Z on a Mac) undoes, and Ctrl+Shift+Z or Ctrl+Y redoes; the ref handle has `undo()`, `redo()`, `canUndo()` and `canRedo()` for buttons of your own.

| Rule | Detail |
|---|---|
| Steps | One per action, so a drag is one step and a deletion of several nodes is one step. `batch(fn)` folds several handle calls into one. |
| Kept | The 100 most recent steps (`editor.historyLimit`). A new change after an undo discards what could be redone. |
| Cleared | By loading (`data` prop, `load`, `loadText`) and by `clearHistory()`. |
| Not changed | The view (zoom and pan), and the selection, which is kept for the nodes and the link that still exist. |
| Physics | While `NodeGraph` physics runs, nodes the physics moves stay where they are; only pinned nodes go back to their old positions. |
| Read-only | `readOnly` disables undo and redo. |

### NodeGraph props

| Prop | Type | Default | What it does |
|---|---|---|---|
| `forces` | `{ repel?, linkDistance?, linkStrength?, centerStrength? }` | `900`, `90`, `0.03`, `0.008` (`DEFAULT_FORCES`) | Physics parameters; omitted values keep their default. |
| `physics` | `boolean` | `true` | `false` freezes the layout, so nodes only move when dragged. |
| `requireRoot` | `boolean` | `false` | Keeps one root node: deleting it promotes another, and an empty graph gets a new "Root" node. `setRoot` can move the root to another node but not clear it. |
| `dragSubtree` | `boolean` | value of `requireRoot` | Dragging a node also moves everything below it in the tree `arrange('tree')` would draw (dragging the root moves its whole map). Hold Alt while grabbing to move only that node. Pinned nodes stay put. |
| `nodeShape` | `'circle' \| 'box' \| 'rounded'` | `'circle'` | Circles draw the title inside only if it fits, otherwise above. Boxes grow to hold the title, wrapping long titles onto several lines instead of growing wider. |
| `nodeStyle` | `'filled' \| 'outline'` | `'filled'` | Filled nodes are coloured by `group`; outline draws a hollow ring. |
| `nodeColor` | CSS colour | colour of the node's `group` | One colour for every node's fill or ring. |
| `nodeRadiusScale` | `number` | `1` | Multiplier for the circle radius, which grows with link count. Ignored by boxes. |
| `nodeMaxWidth` | `number` | `160` | Widest a `box` / `rounded` node grows, in world units, before its title wraps onto more lines. Ignored by circles. Changing it doesn't move nodes. |
| `showLabels` | `boolean` | `true` | `false` hides node titles. |

### FlowChart props

| Prop | Type | Default | What it does |
|---|---|---|---|
| `grid` | `number` | `10` | Snap size for dragged nodes; `0` turns snapping off. |
| `nodeMaxWidth` | `number` | `200` | Widest a node grows, in world units, before its title wraps onto more lines. Decisions also grow taller, since a diamond only fits text in its middle. The first auto-layout uses it; changing it later doesn't move nodes. |
| `onRunChange` | `(state: RunState) => void` | | Called when a run starts, steps or stops. See [Run mode](#run-mode). |

### UML diagram props

`ClassDiagram`, `UseCaseDiagram`, `StateDiagram` and `ActivityDiagram` take the same props:

| Prop | Type | Default | What it does |
|---|---|---|---|
| `grid` | `number` | `10` | Snap size for dragged nodes; `0` turns snapping off. |
| `nodeMaxWidth` | `number` | `260` | Widest a node grows, in world units, before its title and members wrap. Changing it doesn't move nodes. |

`SequenceDiagram` takes only `nodeMaxWidth` (default `160`, for the participants' heads). It has no `directed` prop: messages always have a direction.

### Ref handle

All components:

| Method | What it does |
|---|---|
| `load(data)` | Loads `GraphData`, like changing the `data` prop. |
| `loadText(text)` | Loads JSON (with `nodes` and `links` arrays) or the [text format](data-format.md). Throws on invalid input. For Mermaid or DOT, use `load(parseMermaid(text))` (see [Mermaid and DOT](#mermaid-and-dot)). |
| `getData()` | The current graph as `GraphData`. |
| `toText()` | The current graph in the text format. |
| `addNode()` | Adds a node near the centre of the view, linked to the selected node if there is one. |
| `addNodeAt({ x, y })` | Adds a node at a world position (e.g. `world` from `onContextMenu`), linked to the selected node if there is one. |
| `selectAll()` | Selects every node. |
| `deleteSelected()` | Removes the selected link or note, or else every selected node. |
| `updateNode(id, patch)` | Changes `label`, `kind`, `data`, `weight`, `members` or `parent`; fields left out are unchanged, and `null` clears any but `label`. |
| `addNote(id, note?)` | Attaches a [note](data-format.md#notes) `{ text, dx?, dy? }` to a node and selects it. Without `dx`/`dy` it sits beside the node; without `note` it reads "New note". |
| `updateNote(id, index, patch)` | Changes `text`, `dx` or `dy` of the node's note at `index` in its `notes`; `{ dx: null, dy: null }` puts it back beside the node. |
| `removeNote(id, index)` | Removes that note. |
| `editSelectedNote(text?)` | Sets the text of the selected note; without `text` it asks through `onNoteEdit`, or a prompt when that isn't set. |
| `renameSelected(label?)` | Renames the selected node; prompts when no label is given. |
| `labelSelectedEdge(label?)` | Sets the text on the selected link; prompts when no label is given. |
| `updateSelectedEdge(patch)` | Changes `label`, `kind`, `sourceLabel`, `targetLabel` or `directed` of the selected link; fields left out are unchanged, and `null` or empty clears a text. |
| `weightSelected(weight?)` | Sets the weight of the selected link, or the selected node if no link is selected; prompts when omitted, and `null` or empty clears it. `NodeGraph` only: the others ignore weights. |
| `toggleDirected()` | Turns the arrow on the selected link on or off. Does nothing in UML diagrams where the link's kind always has one. |
| `reverseSelectedEdge()` | Flips the selected link (and makes it directed, unless its ends already show the direction). End texts stay with their nodes. |
| `fitView()` | Zooms and pans so the whole graph is visible. |
| `nodeColor(id)` | The colour the node is drawn in right now, or `null` if there is no such node. `FlowChart` and the UML diagrams: the theme's colour for its kind, otherwise the palette colour for its group. `NodeGraph`: the `nodeColor` prop if set, otherwise the palette colour for its group (kinds don't change it). |
| `undo()` / `redo()` | Steps back or forward one change; see [Undo and redo](#undo-and-redo). Return `false` when there is nothing to undo or redo. |
| `canUndo()` / `canRedo()` | Whether `undo()` / `redo()` would do something, e.g. for enabling buttons. Read them again in `onChange`. |
| `batch(fn)` | Runs several handle calls as one action: one `onChange` and one undo step. |
| `clearHistory()` | Forgets every undo and redo step, e.g. after loading and then arranging a graph. |

`NodeGraph` adds:

| Method | What it does |
|---|---|
| `arrange(layout?)` | A one-off layout (default `'force'`, see below) that also works with physics off. Pinned nodes stay put; it fits the view afterwards and reports a `'layout'` change. |
| `setRoot(id \| null)` | Marks the node (kind `root`, drawn with a dashed ring) that `arrange('tree')` and `arrange('radial')` start from. One root at a time; `null` or the current root clears it, unless `requireRoot` is set. |

| `arrange` layout | Result |
|---|---|
| `'force'` | Runs the simulation until it settles. |
| `'circle'` | Spreads the nodes on a ring. |
| `'tree'` | Top-down tree (or forest) from the root. |
| `'radial'` | Root in the middle, its children evenly around it, deeper nodes fanning out inside their parent's sector, away from the root. |
| `'auto'` | Picks from the graph: `'tree'` when the root has at most two children, `'radial'` when it has more, and `'force'` when there is no root. Children are counted as the tree layout sees them, so a directed link into the root doesn't count. Handy after `loadText` for mind maps. |

`FlowChart` adds:

| Method | What it does |
|---|---|
| `autoLayout(direction?)` | Arranges the chart in layers, `'TB'` (top to bottom, default) or `'LR'` (left to right). See [Flowchart features](#flowchart-features). |
| `cycleKind()` | Steps the selected node through process, start, end, decision and io. |
| `resetSelectedRoute()` | Recalculates the selected link's route, discarding its manual bends and attachment sides. |
| `validate()` | Checks the chart and returns `FlowIssue[]`; see [Validation](#validation). |
| `clearIssues()` | Removes the validation highlights. |
| `runStart()`, `runStep(choice?)`, `runStop()` | Run mode; each returns the new `RunState`. See [Run mode](#run-mode). |

`ClassDiagram`, `UseCaseDiagram`, `StateDiagram` and `ActivityDiagram` add:

| Method | What it does |
|---|---|
| `autoLayout(direction?)` | Arranges the diagram in layers, `'TB'` or `'LR'`. Without a direction: left to right for use cases, top to bottom for the others. |
| `cycleKind()` | Steps the selected node, or else the selected link, through the kinds of this type of diagram. |
| `addMember(text?)` | Adds a line below the selected node's title; prompts when no text is given. |
| `editMember(id, index, text?)` | Changes the node's member at `index` in its `members`; prompts when no text is given, and an empty text removes the line. |
| `resetSelectedRoute()` | Recalculates the selected link's route, discarding its manual bends and attachment points. |

`SequenceDiagram` adds:

| Method | What it does |
|---|---|
| `cycleKind()` | Steps the selected message through call, async and reply, a participant through box and actor, or a fragment through alt, opt, loop and par. |
| `addFragment(kind?, label?)` | Draws a fragment (`'alt'` by default, `'opt'`, `'loop'` or `'par'`) around the selected message, with `label` as its condition. `'else'` starts another branch of the fragment the message is in, from that message on. |

## Flowchart features

- **Shapes** come from the node `kind`: `start` and `end` are pills, `decision` a diamond, `io` a parallelogram, anything else a box (see [Data](data-format.md#data)). A dot on a node marks that it carries `data`. Press K, or call `cycleKind()` or `updateNode(id, { kind })`, to change a kind.
- **Link labels**: double-click a link or press L.
- **Snap to grid** while dragging (`grid` prop).
- **Link routing**: links use horizontal and vertical segments and route around node boxes where space permits.
  - Drag a segment to adjust it; select a link and drag either endpoint handle to change its attachment side.
  - Moving a connected node adjusts the nearby route while preserving other manual bends. Moving another node does not reroute a manually adjusted link, so it may overlap that node.
  - To recalculate a selected link, press U or call `resetSelectedRoute()` on the FlowChart ref or `FlowEditor` (the demo's **Refresh route** button does this). This discards that link's manual bends and attachment sides; auto-layout also resets manual routes.
  - Manual routes are saved as link `waypoints` in JSON, not in the text format.
- **Auto-layout**: `autoLayout('TB' | 'LR')` arranges nodes in layers following link direction (cycles are tolerated) and fits the view. The same algorithm is exported as `layeredLayout(editor.graph, sizeOf, { direction, layerGap, nodeGap })`, which works on a mounted editor's graph (defaults `'TB'`, `70`, `40`).

### Validation

`validate()` returns `FlowIssue[]` (`{ level: 'error' | 'warning', code, message, nodeId? }`) and outlines the offending nodes in red until the next edit. It is also available as the pure function `validateFlowchart(data)`.

| `code` | Level | Problem |
|---|---|---|
| `no-start` | warning | No node has kind `start`. |
| `multiple-starts` | warning | An extra start node. |
| `no-end` | warning | No node has kind `end`. |
| `unreachable` | error | The node can't be reached from the start. |
| `dead-end` | warning | A non-end node with no way out. |
| `end-has-outgoing` | warning | An end node has outgoing links. |
| `decision-branches` | warning | A decision with fewer than two branches. |
| `decision-unlabeled` | warning | A decision has a branch without a label. |

### Run mode

A run walks the chart node by node from the start node, highlighting the path. Use it to drive your own logic: `node` includes its `data`.

- `runStart()` starts at the node with kind `start`, else the first node with no incoming link.
- `runStep(choice?)` moves one node on (starting the run if needed). At a fork (`status: 'waiting'`), pass a branch's target id or link label (case-insensitive) as `choice`.
- `runStop()` ends the run. Editing the chart also ends it; moving nodes, links or auto-layout doesn't. Validation highlights follow the same rule.
- `onRunChange(state)` reports each move. Undirected links can be walked both ways.

`RunState` is `{ status, node, choices, path }`:

| Field | Meaning |
|---|---|
| `status` | `'idle'` (not started), `'ready'` (one way forward), `'waiting'` (several ways, pass a choice), `'done'` (on an end node), `'stuck'` (no way forward from a non-end node) |
| `node` | The current node with its `data`, or `null` while idle. |
| `choices` | The ways forward: `{ to, label? }`. |
| `path` | Node ids in the order visited (repeats when the chart loops). |

```tsx
<FlowChart ref={ref} data={data} onRunChange={s => s.node && perform(s.node.data)} />
// ref.current.runStart(); ref.current.runStep('Yes');
```

Without a canvas, `new FlowRunner(data)` does the same with `start()`, `step(choice?)`, `reset()` and `state`.

## UML diagrams

What the kinds, members and containers mean and look like is in [Data and text format](data-format.md#uml-diagrams). `UML_KINDS[type]` lists each diagram's `{ nodes, links }` kinds, e.g. for a menu.

- **Layout**: `autoLayout` puts superclasses above subclasses and wholes above parts, lines nodes up with the ones they are linked to, and arranges the contents of each container first. Swimlanes become columns that the flow runs down through.
- **Containers**: dropping a node inside a container puts it in, dropping it outside takes it out (one `'edit'` change); the container it would go into is highlighted while dragging. With Alt the node stays in its container, which stretches. Dragging a container by its title or border moves everything in it. The inside of a container is empty canvas: drag it to pan, double-click it to add a node there.
- **Links** are routed around nodes like in a flowchart, but meet them anywhere along their sides, so that links to the same node don't run on top of each other. Generalizations join at their superclass. Labels move aside when they would cover each other. Drag a segment to adjust it, or an endpoint handle of the selected link to attach it elsewhere; press U to go back. Use case diagrams have straight lines instead, which can't be adjusted.
- **Members**: press M to add one, double-click one to edit it.

```tsx
import { ClassDiagram, parseText, UML_KINDS, type UmlDiagramHandle } from '@n1ppe/nodeflow/uml';

<ClassDiagram ref={ref} data={parseText('Dog | +bark(): void\nDog -> Animal :: inheritance')} />
// ref.current.updateNode('Dog', { members: ['+bark(): void', '+sleep(): void'], kind: 'abstract' });
// ref.current.updateSelectedEdge({ kind: 'composition', sourceLabel: '1', targetLabel: '0..*' });
```

### Sequence diagrams

- All positions follow from the order of the data, so there is no layout to run: dragging a participant or a message changes its place in the order. Moving participants is a `'layout'` change, moving messages an `'edit'`.
- Dragging a message past the edge of a fragment moves it in or out. A link drawn between two lifelines becomes a message at the height where it was drawn.
- Save them as JSON, or with `toText()`. When you use `graphToText` yourself, pass `{ nodeOrder: true }` so the participants keep their order.

## Mermaid and DOT

| Function | Exported from | Does |
|---|---|---|
| `graphToMermaid(data)`, `graphToDot(data)` | every entry point | Export any `GraphData`. |
| `parseMermaid(text)`, `parseDot(text)` | `@n1ppe/nodeflow/flowchart`, `@n1ppe/nodeflow` | Import the supported flowchart subset. Return `GraphData`, or throw on invalid or unsupported input. |

```tsx
import { graphToMermaid, parseMermaid } from '@n1ppe/nodeflow/flowchart';

const diagram = graphToMermaid(ref.current!.getData());
ref.current!.load(parseMermaid(diagram));
```

See [Mermaid and DOT](data-format.md#mermaid-and-dot) for the syntax, shape inference and what is not preserved. The handle's `loadText` accepts only JSON or nodeFlow text, not diagrams.

## Using several in one app

They are separate components, so switch between them with state and carry the graph across with `getData()`:

```tsx
const switchTo = (next) => {
  setData(ref.current.getData());   // the new component loads it on mount
  setMode(next);
};
{mode === 'flowchart' ? <FlowChart ref={ref} data={data} /> : <NodeGraph ref={ref} data={data} />}
```

When going to a flowchart, drop `x`/`y` from the nodes if you want it to arrange the graph itself (a flowchart arranges any graph that has unpositioned nodes). See [`demo/App.tsx`](../demo/App.tsx).

## Without the React components

`mountNodeGraph(canvas)`, `mountFlowchart(canvas, maxWidth?)`, `mountUml(canvas, type, maxWidth?)` (`type` is `'class'`, `'usecase'`, `'state'` or `'activity'`) and `mountSequence(canvas, maxWidth?)` put an editor on a `<canvas>` you already have, sized with CSS. They return `{ editor, destroy }`; `destroy()` stops the frame loop and removes the listeners. `react` and `react-dom` must still be installed, because every entry point imports React. A [plain web page example](guide.md#a-plain-web-page-no-react-components) is in the guide.

`editor` is a `ForceEditor`, `FlowEditor`, `UmlEditor` or `SequenceEditor` with the same actions as the ref handle (`loadGraph`, `fitView`, `updateNode`, `deleteSelected`, `arrange`, `autoLayout`, `validate`, `runStart`, ...), and `editor.graph` holds the live graph. Subscribe with `editor.on(event, fn)`, which returns a function that unsubscribes:

| Event | Payload |
|---|---|
| `change` | `{ data, kind }`, as in [`onChange`](#onchange-kinds) |
| `selection` | `{ node, link, note, nodes }` |
| `nodeclick` | `{ node, x, y }`, canvas pixels |
| `noteedit` | `{ note, rect }`, as in `onNoteEdit`; the editor prompts for the text only while nothing listens |
| `contextmenu` | `{ node, link, note, x, y, world }`; the browser menu is suppressed only while something listens |

History: `editor.undo()`, `editor.redo()`, `editor.canUndo`, `editor.canRedo` (getters), `editor.clearHistory()`, `editor.batch(fn)` and `editor.historyLimit`, as in [Undo and redo](#undo-and-redo).

Renaming, labelling and editing notes prompt with `window.prompt` by default (a note's line breaks show as `\n`); set `editor.promptText = (message, current) => text | null` to use your own UI, or on a platform without one.

### Input from other platforms

The editor recognises gestures itself from raw pointer events, so another input source (a test, a native touch layer) only forwards them:

```ts
editor.pointerDown({ id, x, y, type: 'touch', time }, { link, select, alone }); // overrides optional
editor.pointerMove({ id, x, y, type: 'touch', time });
editor.pointerUp({ id, x, y, type: 'touch', time });
editor.pointerCancel(id);   // or pointerCancel() to end everything
editor.tick(now);           // every frame: fires long presses
editor.setTool('link');     // same as the tool prop
editor.keyDown('Delete');   // keyboard shortcuts; keyDown('a', { ctrl: true }) selects all, keyDown('z', { ctrl: true }) undoes
```

`x`/`y` are view pixels from the canvas' top-left corner, `time` is in ms on one steady clock. `editor.cursor` reports the cursor to show.

| Gesture | Rule |
|---|---|
| Tap | moves less than 4px (mouse) or 10px (touch) |
| Double tap | a second tap within 300ms and 20px |
| Long press (touch) | held 500ms without moving: opens the context menu |
| Pinch | two fingers zoom and pan |

`keyDown` handles Delete/Backspace, Escape, Ctrl+A, Ctrl+Z (undo), Ctrl+Shift+Z and Ctrl+Y (redo), F2 (rename, or edit the selected note), N (add a note to the selected node), W (weight), D (arrow on/off) and R (reverse), plus U (reset route), K (cycle kind) and L (label link) in flowcharts and UML diagrams, M (add a member) in UML diagrams, and F (add a fragment) in sequence diagrams. It returns whether it used the key.

### Themes

The `theme` prop takes `'dark'` (the default), `'light'` or a `Theme` object of your own. Start from a built-in one and change what you need:

```tsx
import { LIGHT_THEME, type Theme } from '@n1ppe/nodeflow';

const paper: Theme = { ...LIGHT_THEME, background: '#fffdf6', palette: ['#355070', '#b56576', '#6d597a'] };

<NodeGraph data={graph} theme={paper} />
```

| Field | Colours |
|---|---|
| `background` | The canvas, and the box behind link labels. |
| `nodeText` | Titles on filled nodes and the flowchart's data dot. |
| `outsideLabel` | Titles drawn above nodes too small to hold them, and of UML containers and actors; UML start, end and fork marks. |
| `selected`, `selectedText` | The selected link and its label. |
| `highlight` | Selected and pinned node rings, links of the hovered or selected node. |
| `handle` | Fill of the selected flowchart link's endpoint handles. |
| `link`, `linkDirected`, `linkDimmed`, `linkText` | Undirected, directed and dimmed links, and link labels. `linkStyle.color` overrides the first three. |
| `linking` | The link being drawn. |
| `group`, `marqueeFill` | Multi-selection outlines and the selection box. |
| `weight` | Node weights. |
| `note`, `noteBorder`, `noteText` | Notes: background, outline (and the line to the node), text. |
| `root` | The node graph's dashed root ring. |
| `flagged`, `visited`, `current` | Flowchart validation flags, and the run's visited path and current node. |
| `palette` | Node colours, picked by group. `nodeColor` overrides it in `NodeGraph`. |
| `kinds` | Flowchart node colours by kind (`start`, `end`, `decision`, `io`); other kinds use `palette`. |
| `umlKinds` | UML node colours by kind (`interface`, `abstract`, `enum`, `actor`, `choice`, `decision`, `merge`, `object`); other kinds use `palette`. |
| `compartment`, `compartmentText` | The lists of members below a UML node's title. Also the bars and fragment labels of sequence diagrams. |
| `container`, `containerBorder` | UML containers and fragments: background and outline. Lifelines use the outline's colour. |

Without React, set `editor.theme` to a `Theme` object; the next frame uses it.

To find the colour a node is drawn in (for a legend, say), call `nodeColor(id)` on the ref handle or the editor. It applies the theme, the node's kind and group, and `NodeGraph`'s `nodeColor` prop the same way the canvas does.

### Drawing elsewhere

The editor describes every frame as a `Scene` that is independent of the browser; `mountView` paints it on a canvas with `paintScene(ctx, scene, viewport, dpr?)`. To draw somewhere else (a native canvas, an SVG, a test), call `editor.scene()` each frame and paint its `commands` in order:

| `type` | Fields | Paint |
|---|---|---|
| `rect` | `x, y, w, h, radius?` | rectangle, rounded when `radius` is set |
| `circle` | `x, y, r` | circle |
| `poly` | `points, closed?` | polyline, closed into a polygon when `closed` |
| `text` | `x, y, text, size, baseline` | text centred on `x`, `size` px system-ui, `baseline` `'middle'` or `'alphabetic'` |

- **Coordinates** and sizes are in world units: apply `editor.viewport` (`screen = world * k + (x, y)`).
- **Style**: every command may carry `fill` (painted first), `stroke` with `lineWidth`, `dash` (world units) and `alpha` (0–1).
- **Tags**: each command says what it shows, with `role` (`'node'`, `'node-ring'`, `'label'`, `'link'`, `'arrow'`, `'link-label'`, `'run-path'`, `'handle'`, `'group'`, `'marquee'`, `'rubber-band'`, `'weight'`, `'data-dot'`, `'note'`, `'note-text'`, `'note-tether'`; in UML diagrams also `'member'`, `'divider'`, `'container'`, `'link-end-label'`, `'lifeline'`, `'activation'`) and `node` (id), `link` (index in the graph's links) or `note` (index in the node's `notes`, next to `node`). This is handy for tests and for hit areas of your own.
- **Text widths** come from a canvas by default. Without a DOM, call `setTextMeasurer((text, size) => width)` before mounting (sizes computed earlier are cached); `null` restores the default.

## All exports

From every entry point:

| Export | What |
|---|---|
| `Editor` | Base class of every editor. |
| `parseText`, `graphToText(data, options?)` | Text format → `GraphData` and back. `{ nodeOrder: true }` keeps the order of the nodes, for sequence diagrams. |
| `parseDefinition` | Text format or JSON → `GraphData` (what `loadText` uses); throws on invalid input. |
| `graphToMermaid`, `graphToDot` | Diagram export. |
| `graphFormatPrompt(type?)`, `GRAPH_FORMAT_PROMPT`, `loadFromAIText`, `cleanAIText` | Generating graphs with an AI; see [Generating graphs with AI](data-format.md#generating-graphs-with-ai). |
| `randomGraphData(n = 40)` | A random connected graph with five colour groups, for trying things out. |
| `DARK_THEME`, `LIGHT_THEME` | The built-in themes; see [Themes](#themes). |
| `paintScene`, `setTextMeasurer` | Drawing; see [Drawing elsewhere](#drawing-elsewhere). |
| Types | `GraphData`, `NodeData`, `LinkData`, `NoteData`, `AttachedNote`, `NodeId`, `Selection`, `ContextMenuInfo`, `GraphProps`, `GraphHandle`, `NodePatch`, `LinkPatch`, `NotePatch`, `NoteRect`, `LinkStyle`, `LinkLook`, `LinkEnd`, `TextOptions`, `Theme`, `ThemeOption`, `Tool`, `ChangeEvent`, `CommitKind`, `EditorEvents`, `KeyModifiers`, `PointerInput`, `PointerType`, `GestureOverrides`, `Cursor`, `NodeShape`, `GraphView`, `Scene`, `DrawCommand`, `DrawStyle`, `DrawTag`, `SceneRole`, `TextMeasurer`, `AIGraphResult`, `AIGraphType` |

From `@n1ppe/nodeflow/graph`:

| Export | What |
|---|---|
| `NodeGraph`, `mountNodeGraph`, `ForceEditor` | Component, mount helper and editor. |
| `DEFAULT_FORCES` | The default `forces`. |
| `ROOT_KIND` | The root node kind, `'root'`. |
| Types | `NodeGraphProps`, `NodeGraphHandle`, `ArrangeLayout`, `NodeShapeKind`, `NodeStyle`, `Forces` |

From `@n1ppe/nodeflow/flowchart`:

| Export | What |
|---|---|
| `FlowChart`, `mountFlowchart`, `FlowEditor` | Component, mount helper and editor. |
| `layeredLayout` | The auto-layout algorithm. |
| `validateFlowchart` | Validation as a pure function. |
| `FlowRunner` | Run mode without a canvas. |
| `FLOW_KINDS` | The kinds a flowchart draws specially, with their shape (their colours are in the theme's `kinds`). |
| `parseMermaid`, `parseDot` | Diagram import. |
| Types | `FlowChartProps`, `FlowChartHandle`, `FlowDirection`, `LayoutOptions`, `FlowIssue`, `FlowShape`, `RunChoice`, `RunState` |

From `@n1ppe/nodeflow/uml`:

| Export | What |
|---|---|
| `ClassDiagram`, `UseCaseDiagram`, `StateDiagram`, `ActivityDiagram`, `mountUml`, `UmlEditor` | Components, mount helper and editor (`new UmlEditor('class')`). |
| `SequenceDiagram`, `mountSequence`, `SequenceEditor` | The same for sequence diagrams. |
| `UML_KINDS` | The node and link kinds of each type of diagram. |
| `SEQUENCE_FRAGMENTS` | The node kinds that are fragments. |
| Types | `UmlType`, `UmlGraphType` (all but `'sequence'`), `UmlDiagramProps`, `UmlDiagramHandle`, `UmlDiagramComponent`, `SequenceDiagramProps`, `SequenceDiagramHandle`, `FlowDirection` |

`@n1ppe/nodeflow` exports all of the above.

To try a local build in another project before publishing: `npm run build`, then `npm link` here and `npm link @n1ppe/nodeflow` there (or `npm i ../path/to/this/repo`).
