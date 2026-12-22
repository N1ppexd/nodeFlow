# nodeFlow

An interactive node graph editor for React: thin React components on a canvas core.

- **NodeGraph**: free-form graphs with optional physics, layouts, and node and link weights.
- **FlowChart**: shaped nodes, labelled and routed links, auto-layout, validation, and a step-by-step runner.
- Both share a data model with arbitrary JSON node data and a compact text format.
- Export graphs as Mermaid or DOT, and import a documented subset of either into flowcharts.
- Notes: text attached to a node that moves with it, for mind maps and comments on a chart.
- Undo and redo (Ctrl+Z, Ctrl+Shift+Z) for every edit and layout change.
- Works with mouse, keyboard and touch: pinch to zoom, long press for the context menu, and a `tool` prop for drawing links or box-selecting without modifier keys.

## Demo

Try the [live demo](https://n1ppexd.github.io/nodeFlow/) for both NodeGraph and FlowChart.

<details>
<summary><b>Node graph</b>: a random graph laid out by the physics simulation, coloured by group.</summary>
<br>

<img src="docs/images/demo-node-graph.png" alt="The Node graph tab: a 30-node random graph in five colours, laid out by physics, beside the physics, node style and link style controls" width="100%">

</details>

<details>
<summary><b>Flowchart</b>: an NPC behaviour flowchart with decisions, labelled Yes/No branches and orthogonally routed links.</summary>
<br>

<img src="docs/images/demo-flowchart.png" alt="The Flowchart tab: an NPC behaviour chart from Start through Patrol area and decisions such as Player detected? and Player in attack range? to Die, beside the layout and run controls" width="100%">

</details>

<details>
<summary><b>Mind map</b>: a NodeGraph with a root node, arranged radially around it, with notes attached to two nodes.</summary>
<br>

<img src="docs/images/demo-mind-map.png" alt="The Mind map tab: Trip in the middle with Flights, Hotel and Packing around it, their children further out, and notes beside Hotel and Passport" width="100%">

</details>

## Install

```sh
npm install @n1ppe/nodeflow react react-dom
```

React is a required peer dependency, except for `@n1ppe/nodeflow/ai` (the AI prompt and parser on their own, e.g. for a server).

## Usage

Each flavour is one React component. Pass it the graph data and it draws an editable graph:

```tsx
<NodeGraph data={graph} />   // free-form graph, laid out by physics
<FlowChart data={chart} />   // flowchart, laid out top to bottom
```

The data is `{ nodes, links }`: write it as an object, or let `parseText` build it from a few lines of text, as in the examples below. Either component fills its parent, so give the parent a height. Both are dark by default; pass `theme="light"` or a theme of your own (see [Themes](docs/api.md#themes)).

### Node graph

```tsx
import { NodeGraph, parseText } from '@n1ppe/nodeflow/graph';

// parseText reads nodeFlow's text format and returns the graph data ({ nodes, links }).
// One link per line: "A -> B" draws an arrow from A to B, "[3]" puts a weight on the link.
// Nodes are created from the names, and the physics simulation lays them out.
const network = parseText(`
Web app -> API
API -> Auth
API -> Database [3]
API -> Cache [1]
API -> Queue
`);

export function Network() {
  return (
    // The graph fills its parent, so give the parent a height.
    <div style={{ height: 360 }}>
      <NodeGraph data={network} nodeShape="rounded" />
    </div>
  );
}
```

<img src="docs/images/example-network.png" alt="The example: Web app links to API, which links to Auth, Queue, Database (weight 3) and Cache (weight 1)" width="600">

### Flowchart

```tsx
import { FlowChart, parseText } from '@n1ppe/nodeflow/flowchart';

// "A :: kind" picks a node's shape (start/end: pill, decision: diamond, others: box)
// and "| Yes" labels a link. FlowChart lays the chart out top to bottom.
const order = parseText(`
Start :: start
Start -> In stock?
In stock? :: decision
In stock? -> Ship order | Yes
In stock? -> Notify customer | No
`);

export function Order() {
  return (
    <div style={{ height: 360 }}>
      <FlowChart data={order} />
    </div>
  );
}
```

<img src="docs/images/example-flowchart-short.png" alt="The example: Start leads to the decision In stock?, with Yes to Ship order and No to Notify customer" width="600">

The [guide](docs/guide.md#examples) has more examples: graph data written as an object, a hand-placed graph with node data, callbacks, a plain web page without the React components, and the text format on its own.

## Run the demo locally

```sh
npm install
npm run dev
```

To try the library from another local project, build it with `npm run build`, run `npm link` in this repository, and then run `npm link @n1ppe/nodeflow` in the other project. See the [API reference](docs/api.md#react-components) for more integration options.

## Documentation

- [Guide](docs/guide.md): more examples, controls, development commands, and project structure.
- [API reference](docs/api.md): entry points, React props and handles, and flowchart features.
- [Data and text format](docs/data-format.md): graph data, text syntax, and generating graphs with AI.

The editors can also be mounted directly on a canvas element (see the [API reference](docs/api.md)); `react` and `react-dom` must still be installed, as they are required peer dependencies. It runs in browsers, including Electron and a WebView inside React Native, but not in native React Native views.

## License

[MIT](LICENSE) © N1ppexd
