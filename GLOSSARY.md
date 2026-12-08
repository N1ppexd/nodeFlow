# nodeFlow

A canvas node-graph editor library with two flavours: a physics node graph and a flowchart.

## Language

### Graph changes

**Commit**:
The single reported change that one user action (or one library call) produces, however many individual modifications it made.
_Avoid_: change event, emit, update

**Edit**:
A commit that changes graph structure or metadata: nodes, links, labels, kinds, data, weights, link direction or the root.
_Avoid_: mutation, modification

**Layout change**:
A commit that only changes where things are drawn: node positions, link routes (waypoints) or pins.
_Avoid_: move, relayout
