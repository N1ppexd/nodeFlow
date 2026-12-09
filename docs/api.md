# API reference

[Home](../README.md) · [Guide](guide.md) · [Data and text format](data-format.md)

## Entry points

- `@n1ppe/nodeflow/graph`: `NodeGraph`, `mountNodeGraph`, `ForceEditor`, forces, and the shared data/format API.
- `@n1ppe/nodeflow/flowchart`: `FlowChart`, `mountFlowchart`, `FlowEditor`, layout, validation, and the shared data/format API.
- `@n1ppe/nodeflow`: everything.

Each dedicated entry only bundles its own flavour: the flowchart build has no physics code and the force build has no flowchart layout or validation.

## Using it in a React project

```tsx
import { NodeGraph, type NodeGraphHandle } from '@n1ppe/nodeflow/graph';
import { FlowChart, type FlowChartHandle } from '@n1ppe/nodeflow/flowchart';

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

The components fill their parent, so give the parent a height.

Props shared by both components:

- `data`: Graph to show. Reloads (layout restarts) when the object identity changes. Passing back the graph from `onChange` does not reset the layout.
- `directed`: New links created in the editor get arrows. Default: `false` for `NodeGraph`, `true` for `FlowChart`. Per-link: `directed: true` in the data.
- `linkStyle`: `{ color?, width?, dashed? }`: link colour (CSS), thickness in world units (default 1) and dashing. Selected and highlighted links keep their own colours.
- `readOnly`: Disables add/remove/rename, link drawing and link-route editing; dragging nodes still works.
- `tool`: `'move'` (default), `'link'` or `'select'`: what dragging does, for touch screens that have no modifier keys. `'link'` draws a link from the pressed node to the one released on; `'select'` box-selects on empty space and toggles tapped nodes (dragging a node still moves it). Shift (link), Ctrl/Cmd (select) and Alt (move one node) override it per gesture.
- `onChange(data, { kind })`: Called once per action that changed the graph, with the full `GraphData`. `kind` is `'edit'` for structure and metadata (nodes, links, labels, kinds, data, weights, direction, root) and `'layout'` for positions, link routes and pins (drag end, arrange/auto-layout, segment and endpoint drags, refresh route, pin). A drag reports once, when it ends. Not called on `data` reloads or for physics movement. To save everything, ignore `kind`; to count edits, skip `'layout'`.
- `onSelectionChange`: `{ node, link, nodes }` of the current selection; `nodes` lists every selected node (Ctrl+click, Ctrl+drag box select, Ctrl+A; Esc clears; Delete removes them all).
- `onContextMenu`: `{ node, link, x, y, world }` on right-click or a touch long press. Opt-in: the browser menu is only suppressed when set. Pair with the handle's `addNodeAt(world)` and `selectAll()`.
- `onNodeClick`: `(node, { x, y })` when a node is clicked (not dragged). `node` includes `data`; `x`/`y` are pixels from the graph's top-left, handy for placing a popup. Opt-in: nothing is shown unless you handle it (the demo shows a data popup this way).

Extra `NodeGraph` props:

- `forces`: Optional `repel`, `linkDistance`, `linkStrength`, and `centerStrength`.
- `physics`: Defaults to `true`; `false` freezes the layout so nodes only move when dragged.
- `requireRoot`: Defaults to `false`. Keeps one root node: deleting it promotes another, and an empty graph gets a new "Root" node. The root can only be moved with `setRoot`.
- `dragSubtree`: Defaults to the value of `requireRoot`. Dragging a node also moves everything below it in the tree `arrange('tree')` would draw (dragging the root moves its whole map); hold Alt while grabbing to move only that node. Pinned nodes stay put.
- `nodeShape`: `'circle'` (default), `'box'`, or `'rounded'`. Boxes grow to hold the title, wrapping long titles onto several lines instead of growing wider; circles draw the title inside only if it fits, otherwise above.
- `nodeStyle`: `'filled'` (default), coloured by `group`, or `'outline'`, a hollow ring.
- `nodeColor`: One CSS colour for every node's fill or ring; defaults to the colour for its `group`.
- `nodeRadiusScale`: Multiplier for the circle radius, which grows with link count; defaults to `1` and is ignored by boxes.
- `nodeMaxWidth`: Widest a `box` / `rounded` node grows, in world units, before its title wraps onto more lines; defaults to `160` and is ignored by circles. Changing it doesn't move nodes.
- `showLabels`: Defaults to `true`; `false` hides node titles.

`FlowChart` also takes `grid`: the snap size for dragged nodes (default 10, `0` = off), and `nodeMaxWidth`: the widest a node grows, in world units, before its title wraps onto more lines (default `200`; decisions grow taller since a diamond only fits text in its middle). Changing it doesn't move nodes.

Ref handle (both): `load`, `loadText`, `getData`, `toText`, `addNode`, `deleteSelected`, `updateNode(id, { label, kind, data })`, `renameSelected(label?)`, `labelSelectedEdge(label?)`, `weightSelected(weight?)`, `toggleDirected`, `reverseSelectedEdge`, `fitView`.

`NodeGraph` adds: `arrange('force' | 'circle' | 'tree' | 'radial' | 'auto')`, a one-off layout that works with physics off and fits the view afterwards, and `setRoot(id | null)`, which marks the node (kind `root`, drawn with a dashed ring) that `arrange('tree')` and `arrange('radial')` start from. `'radial'` puts the root in the middle, spreads its children evenly around it and fans deeper nodes out inside their parent's sector, away from the root. `'auto'` picks from the graph: `'tree'` when the root has at most two children, `'radial'` when it has more and `'force'` when there is no root; children are counted as the tree layout sees them, so a directed link into the root doesn't count. Handy after `loadText` for mind maps.

`FlowChart` adds: `autoLayout('TB' | 'LR')`, `cycleKind()`, `resetSelectedRoute()`, `validate()`, `clearIssues()`.

### Mermaid and DOT

`graphToMermaid(data)` and `graphToDot(data)` export any `GraphData` and are available from all entry points. `parseMermaid(text)` and `parseDot(text)` import the supported flowchart subset and are exported from `@n1ppe/nodeflow/flowchart` and `@n1ppe/nodeflow`. They return `GraphData` or throw on invalid or unsupported input.

```tsx
import { graphToMermaid, parseMermaid } from '@n1ppe/nodeflow/flowchart';

const diagram = graphToMermaid(ref.current!.getData());
ref.current!.load(parseMermaid(diagram));
```

See [Mermaid and DOT](data-format.md#mermaid-and-dot) for syntax, shape inference and data that is not preserved. The ref's existing `loadText` continues to accept only JSON or nodeFlow text; JSON must have `nodes` and `links` arrays, otherwise it throws.

### Using both in one app

They are separate components, so switch between them with state and carry the graph across with `getData()`:

```tsx
const switchTo = (next) => {
  setData(ref.current.getData());   // the new component loads it on mount
  setMode(next);
};
{mode === 'flowchart' ? <FlowChart ref={ref} data={data} /> : <NodeGraph ref={ref} data={data} />}
```

When going to a flowchart, drop `x`/`y` from the nodes if you want it to arrange the graph itself (a flowchart arranges any graph that has unpositioned nodes). See [`demo/App.tsx`](../demo/App.tsx).

Mounting directly on a canvas, without the components: `mountNodeGraph(canvas)` / `mountFlowchart(canvas)` return `{ editor, destroy }`. Subscribe with `editor.on('change' | 'selection', fn)`; the `change` payload is `{ data, kind }` (see `onChange`). `react` and `react-dom` are required peer dependencies even here, because every entry point imports React.

**Input from other platforms.** The editor recognises gestures itself from raw pointer events, so another input source (a test, a native touch layer) only forwards them:

```ts
editor.pointerDown({ id, x, y, type: 'touch', time }, { link, select, alone }); // overrides optional
editor.pointerMove({ id, x, y, type: 'touch', time });
editor.pointerUp({ id, x, y, type: 'touch', time });
editor.pointerCancel(id);   // or pointerCancel() to end everything
editor.tick(now);           // every frame: fires long presses
editor.setTool('link');     // same as the tool prop
```

`x`/`y` are view pixels from the canvas' top-left corner, `time` is in ms on one steady clock.

**Drawing elsewhere.** The editor describes every frame as a `Scene` that is independent of the browser; `mountView` paints it on a canvas with `paintScene`. To draw somewhere else (a native canvas, an SVG, a test), call `editor.scene()` each frame and paint its `commands` in order:

| `type` | Fields | Paint |
|---|---|---|
| `rect` | `x, y, w, h, radius?` | rectangle, rounded when `radius` is set |
| `circle` | `x, y, r` | circle |
| `poly` | `points, closed?` | polyline, closed into a polygon when `closed` |
| `text` | `x, y, text, size, baseline` | text centred on `x`, `size` px system-ui, `baseline` `'middle'` or `'alphabetic'` |

Coordinates and sizes are in world units: apply `editor.viewport` (`screen = world * k + (x, y)`). Every command may carry `fill` (paint first), `stroke` with `lineWidth`, `dash` and `alpha`. Each one is also tagged with what it shows: `role` (`'node'`, `'node-ring'`, `'label'`, `'link'`, `'arrow'`, `'link-label'`, `'run-path'`, `'handle'`, `'group'`, `'marquee'`, `'rubber-band'`, `'weight'`, `'data-dot'`) and `node` (id) or `link` (index in the graph's links), which is handy for tests and for hit areas of your own. Text widths come from a canvas by default; without a DOM, call `setTextMeasurer((text, size) => width)` before mounting. Taps move less than 4px (mouse) or 10px (touch); double taps fall within 300ms and 20px; a touch held 500ms opens the context menu; two fingers pinch-zoom and pan. `editor.cursor` reports the cursor to show.

To use it from another local project before publishing: `npm run build`, then `npm link` here and `npm link @n1ppe/nodeflow` there (or `npm i ../path/to/this/repo`).

## Flowchart extras

- **Shapes** by `kind` (see [Data](data-format.md#data)); a dot on a node marks that it carries `data`.
- **Link labels**: double-click a link or press L.
- **Link routing**: links use horizontal and vertical segments and route around node boxes where space permits. Drag a segment to adjust it; select a link and drag either endpoint handle to change its attachment side. Moving a connected node adjusts the nearby route while preserving other manual bends. To recalculate a selected link, use **Refresh route**, press U, or call `resetSelectedRoute()` on the FlowChart ref or FlowEditor. This discards that link's manual bends and attachment sides; auto-layout also resets manual routes. Manual routes are saved as link `waypoints` in JSON, not text. Moving another node does not reroute a manually adjusted link, so it may overlap that node.
- **Kinds**: press K to cycle the selected node's kind, or `updateNode(id, { kind })`.
- **Snap to grid** while dragging (`grid` prop).
- **Auto-layout**: `autoLayout('TB' | 'LR')` arranges nodes in layers following link direction (cycles are tolerated). Also exported as `layeredLayout`.
- **Validation**: `validate()` returns `FlowIssue[]` and outlines the offending nodes in red until the next edit. Checks: missing/extra start, missing end, unreachable nodes, dead ends, end nodes with outgoing links, decisions with fewer than two branches or unlabeled branches. Also available as the pure function `validateFlowchart(data)`.

- **Run mode**: walks the chart node by node from the start node (kind `start`), highlighting the path. `runStart()`, `runStep(choice?)` and `runStop()` on the ref; `onRunChange(state)` reports each move. `state` is `{ status, node, choices, path }`, where `node` includes its `data`, so you can trigger your own logic per node. At a fork (`status: 'waiting'`) pass a branch's target id or label to `runStep`. Editing the chart ends the run; moving nodes, links or auto-layout doesn't. Validation highlights follow the same rule. Also available without a canvas as `new FlowRunner(data)` with `start()`, `step(choice?)`, `reset()` and `state`.

```tsx
<FlowChart ref={ref} data={data} onRunChange={s => s.node && perform(s.node.data)} />
// ref.current.runStart(); ref.current.runStep('Yes');
```

