# Guide

[Home](../README.md) · [API reference](api.md) · [Data and text format](data-format.md)

## Examples
### Example: a node graph in React

```tsx
import { useRef } from 'react';
import { NodeGraph, type NodeGraphHandle } from '@n1ppe/nodeflow/graph';

export function Network() {
  const ref = useRef<NodeGraphHandle>(null);
  return (
    <>
      <div style={{ height: 500 }}>
        <NodeGraph
          ref={ref}
          data={{
            nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
            links: [{ source: 'a', target: 'b', weight: 5 }, { source: 'a', target: 'c' }],
          }}
          physics={false}                      // draw by hand, nodes don't move
          onChange={graph => console.log(graph)}
        />
      </div>
      <button onClick={() => ref.current?.arrange('tree')}>Arrange as tree</button>
    </>
  );
}
```

### Example: a flowchart in React

```tsx
import { FlowChart, parseText } from '@n1ppe/nodeflow/flowchart';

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
import { mountNodeGraph, parseText } from '@n1ppe/nodeflow/graph';

const canvas = document.querySelector('canvas')!;   // give it a sized container
const { editor, destroy } = mountNodeGraph(canvas);
editor.loadGraph(parseText('A - B\nB - C\nA - C'));
editor.on('change', ({ data, kind }) => console.log(kind, data));   // kind: 'edit' | 'layout'
// destroy() when you are done
```

Use `mountFlowchart` from `@n1ppe/nodeflow/flowchart` the same way.

### Example: just the data (no UI)

```ts
import { parseText, graphToText } from '@n1ppe/nodeflow/flowchart';

const graph = parseText('A -> B | Yes\nA = {"hp": 10}');
console.log(graphToText(graph));
```

Generated graphs from an AI can be loaded with `loadFromAIText` (See [Generating graphs with AI](data-format.md#generating-graphs-with-ai)).


## Developing locally

```sh
npm install
npm run dev          # demo app (demo/) with hot reload
npm run build        # library -> dist/ (ESM + CJS + .d.ts)
npm run build:demo   # static demo -> dist-demo/
npm run typecheck
```

## Controls

Shift+drag node to node adds an edge; click an edge or node (canvas focused) and press Delete to remove;
F2 renames; W sets the weight of the selected link (or node); D toggles the selected edge's arrow; R reverses it; double-click background to add a node; wheel zooms; drag background pans.
In `NodeGraph`, double-click a node to pin it. In `FlowChart`, double-click a node to rename it, a link to label it.

Touch screens: drag to move nodes or pan, pinch with two fingers to zoom, double tap where you would double-click, long press where you would right-click. There are no modifier keys, so set the `tool` prop (`'link'` to draw links, `'select'` to box-select and toggle nodes) from your own toolbar.

## Structure

```
src/
  index.ts              everything; common.ts is the API shared by both flavours
  core/                 no DOM: types, graph model, text format, viewport
  canvas/               shared editor base class, gesture recognition, scene builder, canvas painter, browser input adapter, mount helper
  graph/                physics simulation, circle nodes, ForceEditor, NodeGraph (React)
  flowchart/            layered layout, box/diamond shapes, validation, FlowEditor, FlowChart (React)
  react/shared.tsx      hook and handle shared by the React components
demo/                   demo app (React) using the library source
```
