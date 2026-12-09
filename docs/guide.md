# Guide

[Home](../README.md) · [API reference](api.md) · [Data and text format](data-format.md)

- [Examples](#examples): [node graph](#a-node-graph-in-react), [flowchart](#a-flowchart-in-react), [plain web page](#a-plain-web-page-no-react-components), [just the data](#just-the-data-no-ui)
- [Developing locally](#developing-locally)
- [Controls](#controls)
- [Structure](#structure)

## Examples

### A node graph in React

A hand-placed map with travel costs on the links:

```tsx
import { NodeGraph } from '@n1ppe/nodeflow/graph';
import type { GraphData } from '@n1ppe/nodeflow';

// A hand-placed map: nodes with x/y stay where you put them (physics is off below).
// Positions are in world units; (0, 0) starts in the middle of the view. Nodes with x/y are
// pinned (drawn with a ring); double-click one to unpin it.
// `data` keeps any JSON with a node; it isn't drawn, but onNodeClick and getData() return it.
// Link weights are drawn on the links, e.g. as travel costs.
const quest: GraphData = {
  nodes: [
    { id: 'village', label: 'Village', x: -180, y: 0 },
    { id: 'forest', label: 'Forest', x: 0, y: -90, data: { danger: 2 } },
    { id: 'cave', label: 'Cave', x: 0, y: 90, data: { danger: 4 } },
    { id: 'castle', label: 'Castle', x: 180, y: 0, data: { boss: 'Dragon' } },
  ],
  links: [
    { source: 'village', target: 'forest', weight: 2 },
    { source: 'village', target: 'cave', weight: 5 },
    { source: 'forest', target: 'castle', weight: 4 },
    { source: 'cave', target: 'castle', weight: 1 },
  ],
};

export function Quest() {
  return (
    <div style={{ height: 400 }}>
      <NodeGraph
        data={quest}
        physics={false}                                         // nodes only move when dragged
        onNodeClick={node => console.log(node.label, node.data)}
        onChange={(graph, { kind }) => console.log(kind, graph)} // 'edit' or 'layout', once per action
      />
    </div>
  );
}
```

<img src="images/example-quest.png" alt="The example: Village links to Forest (2) and Cave (5); Forest and Cave link to Castle (4 and 1)" width="600">

### A flowchart in React

A flowchart written in nodeFlow's text format:

```tsx
import { FlowChart, parseText } from '@n1ppe/nodeflow/flowchart';

// parseText turns nodeFlow's text format into graph data ({ nodes, links }), one statement per line:
//   A -> B          a link from A to B; nodes are created from the names you use
//   A -> B | Yes    a link labelled "Yes"
//   A :: decision   sets A's kind, which picks its shape: start and end are pills,
//                   decision is a diamond, io a parallelogram, anything else a box
// The nodes get no positions, so FlowChart lays them out top to bottom.
const order = parseText(`
Start :: start
Start -> Check stock
Check stock -> In stock?
In stock? :: decision
In stock? -> Ship order | Yes
In stock? -> Notify customer | No
Ship order -> Done
Notify customer -> Done
Done :: end
`);

export function Order() {
  return (
    <div style={{ height: 460 }}>
      <FlowChart data={order} onNodeClick={node => console.log('clicked', node.label)} />
    </div>
  );
}
```

<img src="images/example-flowchart.png" alt="The example: Start, Check stock, the decision In stock? with Yes to Ship order and No to Notify customer, both ending in Done" width="600">

### A plain web page (no React components)

`mountNodeGraph` puts the same editor on a `<canvas>` you already have. `react` and `react-dom` must still be installed (they are peer dependencies).

```ts
import { mountNodeGraph, parseText } from '@n1ppe/nodeflow/graph';

// The graph in nodeFlow's text format: "A - B" is a link without an arrow, "A -> B" one with an arrow.
const triangle = parseText(`
A - B
B - C
A - C
`);

// Size the canvas with CSS (e.g. width: 100%; height: 400px); the editor follows its size.
const canvas = document.querySelector('canvas')!;
const { editor, destroy } = mountNodeGraph(canvas);
editor.loadGraph(triangle);

// Called once per action; kind is 'edit' (structure, labels, data) or 'layout' (positions).
editor.on('change', ({ data, kind }) => console.log(kind, data));

// Call destroy() when you remove the canvas: it stops the animation loop and the listeners.
```

Use `mountFlowchart` from `@n1ppe/nodeflow/flowchart` the same way.

### Just the data (no UI)

The text format and the data model work without drawing anything, e.g. on a server or in a build script:

```ts
import { parseText, graphToText } from '@n1ppe/nodeflow/flowchart';

// parseText: text format -> GraphData. "= {json}" attaches data to a node.
const dialogue = parseText(`
Start :: start
Start -> Ask name
Ask name -> Greet | Got it
Greet = {"text": "Hello!"}
`);
// dialogue.nodes: [
//   { id: 'Start', label: 'Start', kind: 'start' },
//   { id: 'Ask name', label: 'Ask name' },
//   { id: 'Greet', label: 'Greet', data: { text: 'Hello!' } },
// ]
// dialogue.links: [
//   { source: 'Start', target: 'Ask name', directed: true },
//   { source: 'Ask name', target: 'Greet', directed: true, label: 'Got it' },
// ]

// graphToText: GraphData -> text format (kinds and data first, then the links).
console.log(graphToText(dialogue));
// Start :: start
// Greet = {"text":"Hello!"}
// Start -> Ask name
// Ask name -> Greet | Got it
```

Generated graphs from an AI can be loaded with `loadFromAIText` (see [Generating graphs with AI](data-format.md#generating-graphs-with-ai)). The whole text format is described in [Data and text format](data-format.md).


## Developing locally

```sh
npm install
npm run dev             # demo app (demo/) with hot reload
npm test                # every tests/*.test.ts; `npm test -- gesture` runs only matching files
npm run typecheck
npm run build           # library -> dist/ (ESM + CJS + .d.ts)
npm run check:package   # after a build: type-checks a consumer of dist (bundler, nodenext ESM and CommonJS)
npm run build:demo      # static demo -> dist-demo/
```

`npm publish` runs the typecheck, the tests, the build and the package check first (`prepublishOnly`).

## Controls

Keyboard shortcuts work while the canvas has focus (click it first).

| Action | Mouse and keyboard |
|---|---|
| Move a node | drag it |
| Pan | drag the background |
| Zoom | mouse wheel |
| Add a node | double-click the background |
| Draw a link | Shift+drag from one node to another |
| Select | click a node or link |
| Select several | Ctrl/Cmd+click toggles a node, Ctrl/Cmd+drag on the background box-selects, Ctrl/Cmd+A selects all, Esc clears |
| Delete | Delete or Backspace removes the selected link, or every selected node |
| Rename the selected node | F2 |
| Weight of the selected link (or node) | W (NodeGraph only) |
| Arrow on the selected link on/off | D |
| Reverse the selected link | R |
| Context menu | right-click, only when the app sets `onContextMenu` |

In `NodeGraph`:

| Action | Control |
|---|---|
| Pin or unpin a node | double-click it (pinned nodes have a ring and stay put) |
| Move only one node when `dragSubtree` is on | Alt+drag |

In `FlowChart`:

| Action | Control |
|---|---|
| Rename a node | double-click it |
| Label a link | double-click it, or select it and press L |
| Cycle the selected node's kind | K (process, start, end, decision, io) |
| Adjust a link's route | drag a segment; select the link and drag an endpoint handle to change its attachment side |
| Restore automatic routing | select the link and press U |

Flowchart links route orthogonally around nodes where space permits. Manual routes follow connected nodes and are saved as `LinkData.waypoints` in JSON (the text format does not keep them); `resetSelectedRoute()` does the same as U, and auto-layout resets every route. See [Flowchart features](api.md#flowchart-features) in the API reference.

**Touch screens**: drag to move nodes or pan, pinch with two fingers to zoom, double tap where you would double-click, long press where you would right-click. There are no modifier keys, so set the `tool` prop (`'link'` to draw links, `'select'` to box-select and toggle nodes) from your own toolbar.

## Structure

```
src/
  index.ts         everything; common.ts is the API shared by both flavours
  core/            no DOM: types, graph model, text format, Mermaid/DOT, AI helpers, text measuring and wrapping, viewport
  canvas/          editor base class, gesture recognition, scene builder, canvas painter, browser input adapter, mount helper
  graph/           physics simulation, circle/box node shapes, tree and radial layouts, ForceEditor, NodeGraph (React)
  flowchart/       shapes, layered layout, link routing, validation, run mode, FlowEditor, FlowChart (React)
  react/shared.tsx hook and handle shared by the React components
demo/              demo app (React) using the library source
docs/              this guide, the API reference, the data format, and screenshots in images/
tests/             plain-assert tests, run by tests/run.mjs
scripts/           check-package.mjs, the type check of the built package
```
