# Guide

[Home](../README.md) · [API reference](api.md) · [Data and text format](data-format.md)

- [Examples](#examples): [node graph](#a-node-graph-in-react), [flowchart](#a-flowchart-in-react), [sequence diagram](#a-sequence-diagram-in-react), [plain web page](#a-plain-web-page-no-react-components), [just the data](#just-the-data-no-ui)
- [System prompts for AI](#system-prompts-for-ai): [node graph](#node-graph), [flowchart](#flowchart), [mind map](#mind-map), [class](#class-diagram), [use case](#use-case-diagram), [state](#state-diagram), [activity](#activity-diagram), [sequence](#sequence-diagram)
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

### A sequence diagram in React

The README has a [class diagram](../README.md#uml-diagrams); the other types work the same way. In a sequence diagram the order of the lines matters:

```tsx
import { SequenceDiagram, parseText } from '@n1ppe/nodeflow/uml';

// Nodes are the participants, from left to right; links are the messages, from top to bottom.
//   User :: actor              draws a participant as a person
//   A -> B | text              a call; ":: reply" makes it the answer to one, ":: async" a message nobody waits for
//   Retry { ... }              puts messages inside a fragment; its kind is loop, opt, alt or par, its title the condition
const checkout = parseText(`
User :: actor
Shop: Web shop
Bank
Retry :: loop
Retry: until paid
User -> Shop | checkout(cart)
Retry {
  Shop -> Bank | charge(total)
  Bank -> Shop :: reply | result
}
Shop -> User :: reply | order number
`);

export function Checkout() {
  return (
    <div style={{ height: 460 }}>
      <SequenceDiagram data={checkout} />
    </div>
  );
}
```

<img src="images/example-sequence.png" alt="The example: User calls checkout on Web shop, which charges Bank in a loop until paid and then replies to User with the order number" width="600">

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

Use `mountFlowchart` from `@n1ppe/nodeflow/flowchart`, or `mountUml(canvas, 'class')` and `mountSequence(canvas)` from `@n1ppe/nodeflow/uml`, the same way.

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

Generated graphs from an AI can be loaded with `loadFromAIText` (see [Generating graphs with AI](data-format.md#generating-graphs-with-ai); the prompts themselves are [below](#system-prompts-for-ai)). The whole text format is described in [Data and text format](data-format.md).


## System prompts for AI

`graphFormatPrompt(type)` from `@n1ppe/nodeflow/ai` builds these. Where you can't import the package (a backend in another language, a no-code tool, a chat window), copy the one for your graph type into the system prompt instead. Parse the reply with `loadFromAIText`, or with `parseText` after removing code fences; see [Generating graphs with AI](data-format.md#generating-graphs-with-ai). `tests/ai.test.ts` checks that these copies match what the code returns.

### Node graph

<!-- prompt:graph -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a node graph.
Use directed (->) or undirected (-) links as fits the description.
Kinds are optional, free-form tags (e.g. "A :: enemy npc"); only "root" means something: it marks the root a tree layout starts from.
Weights are allowed: "A -> B [5]" weights a link, a line "A [3]" weights a node.
Example:
  Town - Forest [4]
  Town - Mine [7]
  Forest - Cave [2]
  Mine - Cave [3]
  Town :: settlement
  Cave = {"loot": "gold"}
  Mine ~ Closed at night, so travel by day
```

### Flowchart

<!-- prompt:flowchart -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a flowchart.
Use directed links (->).
Kinds: "start" (exactly one), "end" (at least one), "decision" (a question; its outgoing links need labels such as Yes/No), "io" (input or output). Leave the kind out for ordinary steps (drawn as process boxes).
No weights.
Example:
  Start :: start
  Check: Is it valid?
  Check :: decision
  Start -> Check
  Check -> Save | Yes
  Check -> Ask | No
  Ask: Ask again
  Ask :: io
  Ask -> Check
  Ask ~ Say which field was wrong
  Save :: end
```

### Mind map

<!-- prompt:mindmap -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a mind map.
Exactly one node has kind "root": the central topic. Every other node is connected as a tree outward from it with undirected links (-), one parent per node.
No other kinds and no weights.
Example:
  Trip :: root
  Trip - Flights
  Trip - Packing
  Flights - Book outbound
  Flights - Book return
  Packing - Passport
  Passport ~ Must be valid for six months after the trip
```

### Class diagram

<!-- prompt:class -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a class diagram.
Each node is a class; use its name as the id.
Kinds: "interface", "abstract" (abstract class), "enum", "package" (holds classes). Leave the kind out for an ordinary class; any other kind is shown as a stereotype.
List attributes, operations and enum values one per line, starting with the class. Operations have parentheses; + - # are public, private and protected:
  A | +name: string
  A | +save(): void
Give each relationship its kind after the link:
  A -> B :: inheritance     A is a subclass of B
  A -> B :: realization     A implements the interface B
  A - B :: composition      B is a part of A and doesn't exist without it
  A - B :: aggregation      B belongs to A but can exist without it
  A -> B :: dependency      A uses B
  A -> B                    A refers to B (association; "A - B" when both know each other)
Multiplicities come after the kind in quotes, the left node's first, and the label goes last:
  A - B :: composition "1" "0..*" | contains
  A -> B :: "0..*" "1"
Put classes in a package, which needs no links of its own:
  Shop { Order, Customer }
No weights.
Example:
  Customer | -name: string
  Customer | +order(cart: Cart): Order
  Order | -total: Money
  Order | +pay(method: Payment): void
  OrderLine | -quantity: int
  Payment :: interface
  Payment | +charge(amount: Money): boolean
  CardPayment | -cardToken: string
  Customer -> Order :: "1" "0..*" | places
  Order - OrderLine :: composition "1" "1..*"
  Order -> Payment :: dependency
  CardPayment -> Payment :: realization
  Payment ~ New payment methods only need to implement this
```

### Use case diagram

<!-- prompt:usecase -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a use case diagram.
Kinds: "actor" (a person or another system that takes part), "system" (the boundary around the use cases). Leave the kind out for use cases and title them with a verb, such as "Place order".
Put the use cases inside the system, which needs no links of its own, and leave the actors outside it:
  Shop { Browse, Buy }
Link each actor to the use cases it takes part in without arrows. Write the actor first ("User - Buy"), but last if it only helps out, such as a payment provider ("Buy - Bank").
Links between use cases have a kind:
  A -> B :: include         doing A always does B as well
  A -> B :: extend          A is an optional addition to B
  A -> B :: inheritance     A is a special case of B (also between two actors)
No weights.
Example:
  Reader :: actor
  Librarian :: actor
  Mail: Mail server
  Mail :: actor
  Library :: system
  Library { Search, Borrow, Check, Reserve, Remind }
  Search: Search the catalogue
  Borrow: Borrow a book
  Check: Check the library card
  Reserve: Reserve a book
  Remind: Send reminders
  Reader - Search
  Reader - Borrow
  Librarian - Remind
  Remind - Mail
  Borrow -> Check :: include
  Reserve -> Borrow :: extend
  Reserve ~ Only when every copy is out
```

### State diagram

<!-- prompt:state -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a state diagram.
Each node is a state and each link (->) a transition. Label transitions with their event, and if needed a guard and an action: "A -> B | submit [valid] / save". A state may link to itself.
Kinds: "start" (exactly one, outside any composite state), "end", "choice" (its outgoing links are labelled with guards), "fork" and "join" (parallel states begin and end), "history", "composite" (a state that holds others). Leave the kind out for ordinary states.
List what a state does, one per line, starting with the state:
  A | entry / start timer
  A | do / show progress
Put states inside a composite state; it can have a start and an end of its own:
  A { AStart, B, C }
No weights.
Example:
  Start :: start
  Start -> Idle
  Idle -> Active | insert coin
  Active :: composite
  Active { Choosing, Dispensing }
  Choosing | entry / show menu
  Choosing -> Choosing | key pressed
  Choosing -> Dispensing | confirm [in stock]
  Dispensing | do / run motor
  Active -> Idle | done / return change
  Active -> Off | power cut
  Off :: end
  Active ~ A power cut ends it, whatever it is doing
```

### Activity diagram

<!-- prompt:activity -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a activity diagram.
Each node is an action and the links (->) show what comes next.
Kinds: "start" (exactly one), "end" (at least one), "decision" (a question; its outgoing links need labels such as Yes/No), "merge" (branches come back together), "fork" (splits into parallel branches), "join" (waits for all of them), "flowend" (ends one branch only), "object" (data that is passed on), "lane" (a column for whoever does the actions). Leave the kind out for actions.
Use lanes when several people or systems take part. Then put every node in one; lanes need no links of their own:
  Customer :: lane
  Customer { Start, Order }
No weights.
Example:
  Customer :: lane
  Shop :: lane
  Customer { Start, Order, Receive, Done }
  Shop { Check, Pack, Refund }
  Start :: start
  Start -> Order
  Order: Place order
  Order -> Check
  Check: In stock?
  Check :: decision
  Check -> Pack | Yes
  Check -> Refund | No
  Pack: Pack and ship
  Pack -> Receive
  Receive: Receive parcel
  Receive -> Done
  Refund -> Done
  Done :: end
  Refund ~ Within three days
```

### Sequence diagram

<!-- prompt:sequence -->
```text
Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.

Create a sequence diagram.
Each node is a participant and each link (->) a message with its text as the label. The order of the lines is the order of the messages, so write every message on a line of its own, without chains.
First list the participants from left to right, one per line. Kind "actor" marks a person; leave the kind out for the others.
Kinds of messages: leave it out for a call that waits for an answer, "reply" for the answer to a call, "async" for a message nobody waits for. Let every call that returns something have its reply:
  A -> B | getPrice(item)
  B -> A :: reply | price
A participant may send a message to itself: "A -> A | check stock".
Put messages inside a fragment with a block. Its kind is "loop", "opt" (only if), "alt" (either or) or "par" (at the same time), and its title is the condition. A block of kind "else" inside an alt or par block starts the next branch:
  Paid :: alt
  Paid: card accepted
  Failed :: else
  Failed: card refused
  Paid {
    A -> B | ship
    Failed {
      A -> B | cancel
    }
  }
No weights.
Example:
  User :: actor
  Shop: Web shop
  Bank
  User -> Shop | checkout(cart)
  Shop -> Shop | reserve items
  Retry :: loop
  Retry: until paid, at most 3 times
  Retry {
    Shop -> Bank | charge(card, total)
    Bank -> Shop :: reply | result
  }
  Shop -> User :: reply | order number
  Shop -> User :: async | confirmation e-mail
  Bank ~ Answers within a second
```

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
| Select | click a node, link or note |
| Add a [note](data-format.md#notes) to the selected node | N |
| Move a note | drag it (it keeps its new offset from the node) |
| Edit a note | double-click it, or select it and press F2 |
| Select several | Ctrl/Cmd+click toggles a node, Ctrl/Cmd+drag on the background box-selects, Ctrl/Cmd+A selects all, Esc clears |
| Delete | Delete or Backspace removes the selected link or note, or every selected node |
| Rename the selected node | F2 |
| Weight of the selected link (or node) | W (`NodeGraph` only) |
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

In the UML diagrams (`ClassDiagram`, `UseCaseDiagram`, `StateDiagram`, `ActivityDiagram`):

| Action | Control |
|---|---|
| Rename a node | double-click its title |
| Add a member (attribute, operation, state action) | select the node and press M |
| Edit a member | double-click it; an empty text removes it |
| Label a link | double-click it, or select it and press L |
| Cycle the kind of the selected node or link | K |
| Move a container with everything in it | drag its title or border |
| Put a node in a container, or take it out | drop it inside or outside |
| Move a node without leaving its container | Alt+drag: the container stretches |
| Adjust or reset a link's route | as in `FlowChart` (not in use case diagrams, which have straight lines) |

In `SequenceDiagram`, where all positions follow from the order:

| Action | Control |
|---|---|
| Add a participant | double-click the background; it goes between the ones beside it |
| Add a message | Shift+drag from one lifeline to another, at the height where it should go |
| Move a participant or a message | drag it; a message also moves into and out of fragments |
| Put the selected message in a fragment | F (then K for its kind, F2 for its condition) |
| Cycle the kind of what is selected | K (call, async, reply; box, actor; alt, opt, loop, par) |
| Label a message | double-click it, or select it and press L |

Flowchart links route orthogonally around nodes where space permits. Manual routes follow connected nodes and are saved as `LinkData.waypoints` in JSON (the text format does not keep them); `resetSelectedRoute()` does the same as U, and auto-layout resets every route. See [Flowchart features](api.md#flowchart-features) in the API reference.

**Touch screens**: drag to move nodes or pan, pinch with two fingers to zoom, double tap where you would double-click, long press where you would right-click. There are no modifier keys, so set the `tool` prop (`'link'` to draw links, `'select'` to box-select and toggle nodes) from your own toolbar.

## Structure

```
src/
  index.ts         everything; common.ts is the API shared by every flavour
  core/            no DOM: types, graph model, text format, Mermaid/DOT, AI helpers, text measuring and wrapping, viewport
  canvas/          editor base class, gesture recognition, scene builder, canvas painter, browser input adapter, mount helper
  graph/           physics simulation, circle/box node shapes, tree and radial layouts, ForceEditor, NodeGraph (React)
  routed/          what flowcharts and UML diagrams share: grid, layered layout, link routing, RoutedEditor
  flowchart/       shapes, validation, run mode, FlowEditor, FlowChart (React)
  uml/             notation of each type, shapes, containers, UmlEditor and its React components; sequence/ has the sequence diagram
  react/shared.tsx hook and handle shared by the React components
demo/              demo app (React) using the library source
docs/              this guide, the API reference, the data format, and screenshots in images/
tests/             plain-assert tests, run by tests/run.mjs
scripts/           check-package.mjs, the type check of the built package
```
