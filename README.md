# nodeFlow

An interactive node graph editor for React: thin React components on a canvas core.

- **NodeGraph**: free-form graphs with optional physics, layouts, and node and link weights.
- **FlowChart**: shaped nodes, labelled and routed links, auto-layout, validation, and a step-by-step runner.
- Both share a data model with arbitrary JSON node data and a compact text format.
- Export graphs as Mermaid or DOT, and import a documented subset of either into flowcharts.
- Works with mouse, keyboard and touch: pinch to zoom, long press for the context menu, and a `tool` prop for drawing links or box-selecting without modifier keys.

## Demo

Try the [live demo](https://n1ppexd.github.io/nodeFlow/) for both NodeGraph and FlowChart.

Flowchart links route orthogonally around nodes where space permits. Drag a link segment to adjust it; select the link and drag an endpoint handle to change its attachment side. Manual routes follow connected nodes and are saved as `LinkData.waypoints` in JSON. Select a link and choose **Refresh route** or press U to restore automatic routing, discarding its manual bends and attachment sides. Auto-layout also resets routes. The text format does not preserve routes.

<img src="image.png" alt="NodeGraph demo" width="100%">

<img src="image-1.png" alt="FlowChart demo" width="100%">

## Getting started

Install it from npm, together with React (a required peer dependency):

```sh
npm install @n1ppe/nodeflow react react-dom
```

To run the demo locally, clone this repository and run:

```sh
npm install
npm run dev
```

To use the library from another local project, build it with `npm run build`, run `npm link` in this repository, and then run `npm link @n1ppe/nodeflow` in the other project. See the [API reference](docs/api.md#using-it-in-a-react-project) for more integration options.

### React example

A service map drawn with `NodeGraph`. The data is a plain object of nodes and links, and the physics simulation lays it out:

```tsx
import { useRef } from 'react';
import { NodeGraph, type NodeGraphHandle } from '@n1ppe/nodeflow/graph';
import type { GraphData } from '@n1ppe/nodeflow';

// The graph to show. Each node needs a unique `id`; `label` is the text drawn on it.
// Links connect node ids. These nodes have no x/y, so the physics simulation places them.
const network: GraphData = {
  nodes: [
    { id: 'web', label: 'Web app' },
    { id: 'api', label: 'API' },
    { id: 'auth', label: 'Auth' },
    { id: 'db', label: 'Database' },
    { id: 'cache', label: 'Cache' },
    { id: 'queue', label: 'Queue' },
  ],
  links: [
    { source: 'web', target: 'api', directed: true },             // directed: draws an arrow
    { source: 'api', target: 'auth', directed: true },
    { source: 'api', target: 'db', directed: true, weight: 3 },   // weight: drawn on the link
    { source: 'api', target: 'cache', directed: true, weight: 1 },
    { source: 'api', target: 'queue', directed: true },
  ],
};

export function Network() {
  // The handle runs actions on the graph: arrange, fitView, getData, loadText, ...
  const ref = useRef<NodeGraphHandle>(null);
  return (
    <>
      {/* The graph fills its parent, so give the parent a height. */}
      <div style={{ height: 400 }}>
        <NodeGraph ref={ref} data={network} nodeShape="rounded" />
      </div>
      <button onClick={() => ref.current?.arrange('tree')}>Arrange as tree</button>
    </>
  );
}
```

<img src="docs/images/example-network.png" alt="The example: Web app links to API, which links to Auth, Database (weight 3), Cache (weight 1) and Queue" width="600">

More examples, including a flowchart and a hand-placed graph, are in the [guide](docs/guide.md#examples).

## Documentation

- [Guide](docs/guide.md): more examples, controls, development commands, and project structure.
- [API reference](docs/api.md): entry points, React props and handles, and flowchart features.
- [Data and text format](docs/data-format.md): graph data, text syntax, and generating graphs with AI.

The editors can also be mounted directly on a canvas element (see the [API reference](docs/api.md)); `react` and `react-dom` must still be installed, as they are required peer dependencies. It runs in browsers, including Electron and a WebView inside React Native, but not in native React Native views.

## License

[MIT](LICENSE) © N1ppexd
