import type { GraphData } from '../src';

export const DEFAULT_COUNT = 5;

export const newMindMap = (): GraphData => ({ nodes: [{ id: 'root', label: 'Central idea', kind: 'root' }], links: [] });

export const MINDMAP_EXAMPLE = `Trip :: root
Trip - Flights
Trip - Hotel
Trip - Packing
Flights - Book outbound
Flights - Book return
Packing - Clothes
Packing - Passport`;

// Flowchart node kinds offered in the Kind dropdown ('' = plain process box)
export const KINDS: [string, string][] = [['', 'Process'], ['start', 'Start'], ['end', 'End'], ['decision', 'Decision'], ['io', 'Input / output']];

// Link weights are distances; node weights are costs for a traversal to play with
export const WEIGHTED_EXAMPLE = `S [0]
A [2]
B [3]
S - A [7]
S - B [2]
A - B [3]
A - C [1]
B - D [5]
C - T [4]
D - T [2]
C - D [6]`;

// The Skip link jumps over the middle steps and has to bend around them
export const ROUTING_EXAMPLE = `Start :: start
Start -> Load
Load -> Check
Check :: decision
Check -> Save | Yes
Check -> Fail | No
Save -> Done
Fail -> Done
Done :: end
Start -> Done | Skip`;
