# nodeFlow

A canvas node-graph editor library with two flavours: a physics node graph and a flowchart.

## Language

### Graph contents

**Note**:
A block of text attached to one node, kept at an offset from it, so it moves wherever the node goes. It is selected, dragged and edited like a node but isn't part of the graph: links, physics, validation and runs ignore it.
_Avoid_: text field, comment, annotation, label (taken by titles and link text)

### Graph changes

**Commit**:
The single reported change that one user action (or one library call) produces, however many individual modifications it made.
_Avoid_: change event, emit, update

**Edit**:
A commit that changes graph structure or metadata: nodes, links, labels, kinds, data, weights, link direction, notes or the root.
_Avoid_: mutation, modification

**Layout change**:
A commit that only changes where things are drawn: node positions, note offsets, link routes (waypoints) or pins.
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
