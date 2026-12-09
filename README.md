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

Give the graph's container a height; the component fills its parent.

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
            nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
            links: [{ source: 'a', target: 'b', weight: 5 }],
          }}
          physics={false}
        />
      </div>
      <button onClick={() => ref.current?.arrange('tree')}>
        Arrange as tree
      </button>
    </>
  );
}
```

## Documentation

- [Guide](docs/guide.md): more examples, controls, development commands, and project structure.
- [API reference](docs/api.md): entry points, React props and handles, and flowchart features.
- [Data and text format](docs/data-format.md): graph data, text syntax, and generating graphs with AI.

The editors can also be mounted directly on a canvas element (see the [API reference](docs/api.md)); `react` and `react-dom` must still be installed, as they are required peer dependencies. It runs in browsers, including Electron and a WebView inside React Native, but not in native React Native views.

## License

[MIT](LICENSE) © N1ppexd
