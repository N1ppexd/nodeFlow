# nodeFlow

A canvas node-graph editor library with several flavours: a physics node graph, a flowchart and UML diagrams (class, use case, state, activity and sequence).

## Language

### Graph contents

**Note**:
A block of text attached to one node, kept at an offset from it, so it moves wherever the node goes. It is selected, dragged and edited like a node but isn't part of the graph: links, physics, validation and runs ignore it.
_Avoid_: text field, comment, annotation, label (taken by titles and link text)

**Member**:
One line of text listed below a node's title in a UML diagram: an attribute, an operation, an enum value or a state's action.
_Avoid_: field, property (both mean only some members), row

**Container**:
A node that other nodes are drawn inside: a package, system boundary, composite state or swimlane. It has no size of its own; it always fits what is in it.
_Avoid_: group (taken by the multi-selection and by node colours), subgraph, cluster

**Kind**:
The free-form type tag of a node or link. Each flavour draws some kinds in their own way and treats the rest as plain.
_Avoid_: type (taken by the types of diagram)

**End text**:
Text beside one end of a link, usually a multiplicity such as "0..*". It belongs to the node at that end and stays with it when the link is reversed.
_Avoid_: role, cardinality (both mean only some end texts), endpoint label

**Notation**:
What sets one type of UML diagram apart from the others that share an editor: its kinds, their shapes and link ends, and its layout rules.
_Avoid_: style, theme (taken by colours)

### Sequence diagrams

**Participant**:
A node of a sequence diagram: a head with a lifeline below it. Its place among the nodes is its place from left to right.
_Avoid_: actor (one kind of participant), object, lane

**Message**:
A link of a sequence diagram. Its place among the links is its place in time.
_Avoid_: call (one kind of message), event

**Fragment**:
A node of a sequence diagram that is drawn around messages instead of being a participant: a loop, an option, an alternative or one of its branches.
_Avoid_: container (that is for nodes), block (the text format's braces)

### Graph changes

**Commit**:
The single reported change that one user action (or one library call) produces, however many individual modifications it made.
_Avoid_: change event, emit, update

**Edit**:
A commit that changes graph structure or metadata: nodes, links, labels, kinds, data, weights, members, containers, link direction, notes, the order of messages or the root.
_Avoid_: mutation, modification

**Layout change**:
A commit that only changes where things are drawn: node positions, the order of participants, note offsets, link routes (waypoints) or pins.
_Avoid_: move, relayout

**Undo step**:
One commit in the history; undo restores the graph as it was before that commit and reports a commit of the same kind.
_Avoid_: snapshot, revision

### Input

**Gesture**:
One recognised interaction from the first pointer touching down until it ends: a tap, double tap, long press, drag or pinch.
_Avoid_: click handler, mouse action

**Tool**:
The gesture mode the host has chosen, which decides what dragging does: move (nodes and the view), link (draw links between nodes) or select (box-select and toggle nodes).
_Avoid_: mode (taken by the demo's tabs), modifier
