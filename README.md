# force-node-graph

Interactive node graph editor with two flavours that can be used together or on their own:

- **`ForceGraph`**: physics-driven. Nodes repel, links pull, and the layout settles by itself.
- **`FlowChart`**: no physics. Nodes stay where you put them; shaped boxes, labelled links, snapping, auto-layout and validation.

Both share the same data model (nodes carry a title plus an arbitrary JSON `data` object) and a framework-agnostic canvas core, with thin React components on top.

## The parts and how to use them

| Part | What it is | Use it for |
|---|---|---|
| **`ForceGraph`** (`force-node-graph/force`) | Physics-simulated node graph. Physics can be turned off, and one-off `arrange` layouts (force, circle, tree) are available. Supports node and link weights. | Networks, relationship maps, trees, graphs you will run algorithms on |
| **`FlowChart`** (`force-node-graph/flowchart`) | No physics. Shaped nodes by kind (box, diamond, pill, parallelogram), routed links, layered auto-layout, validation and a step-by-step runner. No weights. | Tutorial flows, NPC behaviour, procedural generation steps, system/code flow design |
| **Data and text format** (shared) | `GraphData` JSON plus a compact text format (`A -> B`, `A :: kind`, `A = {json}`). `parseText`, `graphToText`. | Saving, loading, pasting graphs, generating them with an AI |
| **Canvas core** (shared) | Framework-free `ForceEditor` / `FlowEditor` mounted on a `<canvas>` with `mountForceGraph` / `mountFlowchart`. | Plain web pages, or other frameworks (Vue, Svelte, ...) |
| **React components** | `ForceGraph` and `FlowChart`, thin wrappers over the core with props and a ref handle. | React apps |

This is a canvas library, so it runs in browsers (including Electron, and in a WebView inside React Native), not in native React Native views.

### Example: a node graph in React

```tsx
import { useRef } from 'react';
import { ForceGraph, type ForceGraphHandle } from 'force-node-graph/force';

export function Network() {
  const ref = useRef<ForceGraphHandle>(null);
  return (
    <div style={{ height: 500 }}>
      <ForceGraph
        ref={ref}
        data={{
          nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
          links: [{ source: 'a', target: 'b', weight: 5 }, { source: 'a', target: 'c' }],
        }}
        physics={false}                      // draw by hand, nodes don't move
        onChange={graph => console.log(graph)}
      />
      <button onClick={() => ref.current?.arrange('tree')}>Arrange as tree</button>
    </div>
  );
}
```

### Example: a flowchart in React

```tsx
import { FlowChart, parseText } from 'force-node-graph/flowchart';

<div style={{ height: 500 }}>
  <FlowChart
    data={parseText('Start :: start\nStart -> Ready?\nReady? :: decision\nReady? -> Go | Yes\nReady? -> Wait | No')}
    onNodeClick={(node, pos) => showPopup(node, pos)}
  />
</div>
```

Nodes without `x`/`y` are arranged automatically.

### Example: a plain web page (no React)

```ts
import { mountForceGraph, parseText } from 'force-node-graph/force';

const canvas = document.querySelector('canvas')!;   // give it a sized container
const { editor, destroy } = mountForceGraph(canvas);
editor.loadGraph(parseText('A - B\nB - C\nA - C'));
editor.on('change', () => console.log(editor.graph.toData()));
// destroy() when you are done
```

Use `mountFlowchart` from `force-node-graph/flowchart` the same way.

### Example: just the data (no UI)

```ts
import { parseText, graphToText } from 'force-node-graph/flowchart';

const graph = parseText('A -> B | Yes\nA = {"hp": 10}');
console.log(graphToText(graph));
```

Generated graphs from an AI can be loaded with `loadFromAIText` (see below).

```
npm install
npm run dev          # demo app (demo/) with hot reload
npm run build        # library -> dist/ (ESM + CJS + .d.ts)
npm run build:demo   # static demo -> dist-demo/
npm run typecheck
```

The demo is deployed to GitHub Pages on pushes to `main` and can also be deployed
manually via the **Deploy demo to GitHub Pages** Actions workflow. In repository
settings under **Pages > Build and deployment**, select **GitHub Actions** as
the source. The workflow builds with relative asset paths for project Pages URLs.

## Entry points

| Import | Contains |
|---|---|
| `force-node-graph/force` | `ForceGraph`, `mountForceGraph`, `ForceEditor`, forces, plus the shared data/format API |
| `force-node-graph/flowchart` | `FlowChart`, `mountFlowchart`, `FlowEditor`, layout, validation, plus the shared data/format API |
| `force-node-graph` | everything |

Each dedicated entry only bundles its own flavour: the flowchart build has no physics code and the force build has no flowchart layout or validation.

## Using it in a React project

```tsx
import { ForceGraph, type ForceGraphHandle } from 'force-node-graph/force';
import { FlowChart, type FlowChartHandle } from 'force-node-graph/flowchart';

<div style={{ height: 600 }}>
  <ForceGraph
    ref={ref}
    data={{ nodes: [{ id: 'a' }, { id: 'b' }], links: [{ source: 'a', target: 'b' }] }}
    forces={{ repel: 900, linkDistance: 90 }}
    onChange={graph => save(graph)}
    onSelectionChange={sel => console.log(sel)}
  />
</div>
```

The components fill their parent, so give the parent a height.

Props shared by both components:

| Prop | |
|---|---|
| `data` | Graph to show. Reloads (layout restarts) when the object identity changes. Passing back the graph from `onChange` does not reset the layout. |
| `directed` | New links created in the editor get arrows. Default: `false` for `ForceGraph`, `true` for `FlowChart`. Per-link: `directed: true` in the data. |
| `readOnly` | Disables add/remove/rename; dragging still works |
| `onChange` | Called after an edit with the full `GraphData` |
| `onSelectionChange` | `{ node, link, nodes }` of the current selection; `nodes` lists every selected node (Ctrl+click, Ctrl+drag box select, Ctrl+A; Esc clears; Delete removes them all) |
| `onContextMenu` | `{ node, link, x, y, world }` on right-click. Opt-in: the browser menu is only suppressed when set. Pair with the handle's `addNodeAt(world)` and `selectAll()`. |
| `onNodeClick` | `(node, { x, y })` when a node is clicked (not dragged). `node` includes `data`; `x`/`y` are pixels from the graph's top-left, handy for placing a popup. Opt-in: nothing is shown unless you handle it (the demo shows a data popup this way). |

Extra props: `ForceGraph` takes `forces` (`repel`, `linkDistance`, `linkStrength`, `centerStrength`, all optional) and `physics` (default `true`; `false` freezes the layout so nodes only move when dragged, for drawing networks by hand) and `requireRoot` (default `false`; always keeps one root node, so deleting it promotes another and an empty graph gets a new "Root" node, useful for mind maps or behaviour trees; the root can only be moved with `setRoot`) and `nodeShape` (`'circle'` default, `'box'` or `'rounded'`; boxes grow to hold the title, circles draw the title inside only if it fits, otherwise above) and `nodeStyle` (`'filled'` default, coloured by `group`, or `'outline'`, a hollow ring) and `nodeColor` (one CSS colour for every node's fill or ring, default coloured by `group`); `FlowChart` takes `grid` (snap size for dragged nodes, default 10, `0` = off).

Ref handle (both): `load`, `loadText`, `getData`, `toText`, `addNode`, `deleteSelected`, `updateNode(id, { label, kind, data })`, `renameSelected(label?)`, `labelSelectedEdge(label?)`, `weightSelected(weight?)`, `toggleDirected`, `reverseSelectedEdge`, `fitView`.

`ForceGraph` adds: `arrange('force' | 'circle' | 'tree')`, a one-off layout that works with physics off, and `setRoot(id | null)`, which marks the node (kind `root`, drawn with a dashed ring) that `arrange('tree')` starts from.

`FlowChart` adds: `autoLayout('TB' | 'LR')`, `cycleKind()`, `validate()`, `clearIssues()`.

### Using both in one app

They are separate components, so switch between them with state and carry the graph across with `getData()`:

```tsx
const switchTo = (next) => {
  setData(ref.current.getData());   // the new component loads it on mount
  setMode(next);
};
{mode === 'flowchart' ? <FlowChart ref={ref} data={data} /> : <ForceGraph ref={ref} data={data} />}
```

When going to a flowchart, drop `x`/`y` from the nodes if you want it to arrange the graph itself (a flowchart arranges any graph that has unpositioned nodes). See `demo/App.tsx`.

Without React: `mountForceGraph(canvas)` / `mountFlowchart(canvas)` return `{ editor, destroy }`. Subscribe with `editor.on('change' | 'selection', fn)`.

To use it from another local project before publishing: `npm run build`, then `npm link` here and `npm link force-node-graph` there (or `npm i ../path/to/this/repo`).

## Data

```json
{ "nodes": [{ "id": 1, "label": "Open door", "kind": "io", "data": { "sound": "creak" },
              "group": 0, "x": 0, "y": 0, "pinned": true }],
  "links": [{ "source": 1, "target": 2, "directed": true, "label": "Yes" }] }
```

- `label` is the node's title (defaults to the id).
- `data` is any JSON object you want to attach to the node. It is deep-copied in and out, so it is never shared with the editor.
- `kind` is a free-form type tag. `FlowChart` draws `start`, `end` (pills), `decision` (diamond) and `io` (parallelogram) with their own shape and colour; anything else is a plain box.
- Link `label` is drawn by `FlowChart` (e.g. Yes / No on decision branches) and kept by `ForceGraph`.
- `weight` (optional finite number, on nodes and links) is for traversal algorithms (shortest path, cost...) and is a `ForceGraph` feature: it draws weights (link weights at the middle of the link, node weights under the node), the text format and `getData()` keep it, and `updateNode(id, { weight })` / `weightSelected(weight?)` set it (`null` or empty clears it). `FlowChart` ignores weights: it strips them on load and the setters do nothing. Non-numeric values are dropped on load. The library only stores and shows weights; it doesn't run algorithms.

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

`A -> B` and `B -> A` can coexist; any other duplicate link between the same two nodes is ignored.

## Flowchart extras

- **Shapes** by `kind` (see above); a dot on a node marks that it carries `data`.
- **Link labels**: double-click a link or press L.
- **Link routing**: links that would run through other nodes (e.g. ones skipping layers) bend around them automatically; other links stay straight. Routing is recomputed while drawing, so it follows dragged nodes.
- **Kinds**: press K to cycle the selected node's kind, or `updateNode(id, { kind })`.
- **Snap to grid** while dragging (`grid` prop).
- **Auto-layout**: `autoLayout('TB' | 'LR')` arranges nodes in layers following link direction (cycles are tolerated). Also exported as `layeredLayout`.
- **Validation**: `validate()` returns `FlowIssue[]` and outlines the offending nodes in red until the next edit. Checks: missing/extra start, missing end, unreachable nodes, dead ends, end nodes with outgoing links, decisions with fewer than two branches or unlabeled branches. Also available as the pure function `validateFlowchart(data)`.

- **Run mode**: walks the chart node by node from the start node (kind `start`), highlighting the path. `runStart()`, `runStep(choice?)` and `runStop()` on the ref; `onRunChange(state)` reports each move. `state` is `{ status, node, choices, path }`, where `node` includes its `data`, so you can trigger your own logic per node. At a fork (`status: 'waiting'`) pass a branch's target id or label to `runStep`. Editing the chart ends the run. Also available without a canvas as `new FlowRunner(data)` with `start()`, `step(choice?)`, `reset()` and `state`.

```tsx
<FlowChart ref={ref} data={data} onRunChange={s => s.node && perform(s.node.data)} />
// ref.current.runStart(); ref.current.runStep('Yes');
```

Known limitation: links are straight lines, so a link that skips layers can run through nodes in between.

## Generating graphs with AI

1. Put `GRAPH_FORMAT_PROMPT` (the syntax rules plus an example) in your system prompt.
2. Parse the reply with `loadFromAIText(reply)`. It never throws, and it strips code fences, bullets and `-->` / `=>` / `→` arrows. It returns `{ data, warnings }`.
3. Pass `data` to a graph component. If `warnings` isn't empty (or `validateFlowchart(data)` finds issues), send those messages back to the model and ask it to fix its output.

```ts
import { GRAPH_FORMAT_PROMPT, loadFromAIText } from 'force-node-graph/flowchart';
const { data, warnings } = loadFromAIText(modelReply);
```

`parseText(text, warnings?)` also accepts an array, which collects problems instead of throwing on bad JSON.

## Controls

Shift+drag node to node adds an edge; click an edge or node (canvas focused) and press Delete to remove;
F2 renames; W sets the weight of the selected link (or node); D toggles the selected edge's arrow; R reverses it; double-click background to add a node; wheel zooms; drag background pans.
In `ForceGraph`, double-click a node to pin it. In `FlowChart`, double-click a node to rename it, a link to label it.

## Structure

```
src/
  index.ts              everything; common.ts is the API shared by both flavours
  core/                 no DOM: types, graph model, text format, viewport
  canvas/               shared editor base class, renderer base class, mouse/keyboard, mount helper
  force/                physics simulation, circle nodes, ForceEditor, ForceGraph (React)
  flowchart/            layered layout, box/diamond shapes, validation, FlowEditor, FlowChart (React)
  react/shared.tsx      hook and handle shared by the React components
demo/                   demo app (React) using the library source
```
