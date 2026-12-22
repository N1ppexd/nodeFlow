import { ROOT_KIND, type GraphData } from '../src';

export const DEFAULT_COUNT = 5;

export const newMindMap = (): GraphData => ({ nodes: [{ id: 'root', label: 'Central idea', kind: ROOT_KIND }], links: [] });

export const MINDMAP_EXAMPLE = `Trip :: root
Trip - Flights
Trip - Hotel
Trip - Packing
Flights - Book outbound
Flights - Book return
Packing - Clothes
Packing - Passport
Hotel ~ Near the old town,\\nbreakfast included
Passport ~ Check the expiry date!`;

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

export const NPC_EXAMPLE = `{
  "nodes": [
    {
      "id": "Start",
      "label": "Start",
      "group": 0,
      "x": 0,
      "y": -402,
      "pinned": false,
      "kind": "start"
    },
    {
      "id": "Patrol",
      "label": "Patrol area",
      "group": 0,
      "x": 0,
      "y": -302,
      "pinned": false
    },
    {
      "id": "Detect",
      "label": "Player detected?",
      "group": 0,
      "x": -150,
      "y": -230,
      "pinned": false,
      "kind": "decision"
    },
    {
      "id": "Range",
      "label": "Player in attack range?",
      "group": 0,
      "x": -150,
      "y": -100,
      "pinned": false,
      "kind": "decision"
    },
    {
      "id": "Chase",
      "label": "Chase player",
      "group": 0,
      "x": -470,
      "y": 10,
      "pinned": false
    },
    {
      "id": "Attack",
      "label": "Attack player",
      "group": 0,
      "x": 370,
      "y": 60,
      "pinned": false
    },
    {
      "id": "Alive",
      "label": "Enemy still alive?",
      "group": 0,
      "x": 140,
      "y": 60,
      "pinned": false,
      "kind": "decision"
    },
    {
      "id": "Lost",
      "label": "Player lost?",
      "group": 0,
      "x": -470,
      "y": 120,
      "pinned": false,
      "kind": "decision"
    },
    {
      "id": "Search",
      "label": "Search area",
      "group": 0,
      "x": -200,
      "y": 260,
      "pinned": false
    },
    {
      "id": "Found",
      "label": "Player found?",
      "group": 0,
      "x": 0,
      "y": 389,
      "pinned": false,
      "kind": "decision"
    },
    {
      "id": "Die",
      "label": "Die",
      "group": 0,
      "x": 140,
      "y": 170,
      "pinned": false,
      "kind": "end"
    }
  ],
  "links": [
    {
      "source": "Start",
      "target": "Patrol",
      "directed": true
    },
    {
      "source": "Patrol",
      "target": "Detect",
      "directed": true
    },
    {
      "source": "Detect",
      "target": "Range",
      "directed": true,
      "label": "Yes"
    },
    {
      "source": "Detect",
      "target": "Patrol",
      "directed": true,
      "label": "No"
    },
    {
      "source": "Range",
      "target": "Attack",
      "directed": true,
      "label": "Yes"
    },
    {
      "source": "Range",
      "target": "Chase",
      "directed": true,
      "label": "No"
    },
    {
      "source": "Chase",
      "target": "Lost",
      "directed": true
    },
    {
      "source": "Lost",
      "target": "Search",
      "directed": true,
      "label": "Yes",
      "waypoints": [
        {
          "x": -470,
          "y": 260
        },
        {
          "x": -404.0189366861027,
          "y": 260
        },
        {
          "x": -408.10580773046337,
          "y": 260
        }
      ]
    },
    {
      "source": "Lost",
      "target": "Range",
      "directed": true,
      "label": "No"
    },
    {
      "source": "Search",
      "target": "Found",
      "directed": true,
      "waypoints": [
        {
          "x": -200,
          "y": 389
        },
        {
          "x": -100,
          "y": 389
        }
      ]
    },
    {
      "source": "Found",
      "target": "Range",
      "directed": true,
      "label": "Yes",
      "waypoints": [
        {
          "x": 0,
          "y": 195.0705415283474
        },
        {
          "x": -150,
          "y": 195.0705415283474
        }
      ]
    },
    {
      "source": "Found",
      "target": "Patrol",
      "directed": true,
      "label": "No",
      "waypoints": [
        {
          "x": 464.96346414073076,
          "y": 389
        },
        {
          "x": 464.96346414073076,
          "y": -301.7672530446549
        },
        {
          "x": 104.90083312988281,
          "y": -301.7672530446549
        },
        {
          "x": 104.90083312988281,
          "y": -302
        }
      ]
    },
    {
      "source": "Attack",
      "target": "Alive",
      "directed": true
    },
    {
      "source": "Alive",
      "target": "Range",
      "directed": true,
      "label": "Yes"
    },
    {
      "source": "Alive",
      "target": "Die",
      "directed": true,
      "label": "No"
    }
  ]
}`;
