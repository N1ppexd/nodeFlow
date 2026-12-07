// Example graphs in the text format (`A - B` plain, `A -> B` arrow), loaded into the Node graph tab.
// Repeated links make parallel edges and `A - A` is a self-loop (both are NodeGraph-only).
export const GRAPH_EXAMPLES: Record<string, string> = {
  'Path P5': `A - B - C - D - E`,

  'Social connections': `Alice - Ben
Alice - Cara
Alice - Dana
Ben - Cara
Ben - Eli
Cara - Dana
Dana - Eli
Alice - Frank
Ben - Grace
Cara - Hugo
Dana - Iris
Eli - Jules`,

  'Cycle C6': `{
  "nodes": [
    {
      "id": "A",
      "label": "A",
      "group": 0,
      "x": 0,
      "y": -90,
      "pinned": false
    },
    {
      "id": "B",
      "label": "B",
      "group": 0,
      "x": 78,
      "y": -45,
      "pinned": false
    },
    {
      "id": "C",
      "label": "C",
      "group": 0,
      "x": 78,
      "y": 45,
      "pinned": false
    },
    {
      "id": "D",
      "label": "D",
      "group": 0,
      "x": 0,
      "y": 90,
      "pinned": false
    },
    {
      "id": "E",
      "label": "E",
      "group": 0,
      "x": -78,
      "y": 45,
      "pinned": false
    },
    {
      "id": "F",
      "label": "F",
      "group": 0,
      "x": -78,
      "y": -45,
      "pinned": false
    }
  ],
  "links": [
    {
      "source": "A",
      "target": "B"
    },
    {
      "source": "B",
      "target": "C"
    },
    {
      "source": "C",
      "target": "D"
    },
    {
      "source": "D",
      "target": "E"
    },
    {
      "source": "E",
      "target": "F"
    },
    {
      "source": "F",
      "target": "A"
    }
  ]
}`,

  'Triangle K3': `A - B - C - A`,

  'Complete K4': `A - B
A - C
A - D
B - C
B - D
C - D`,

  'Complete K5': `A - B
A - C
A - D
A - E
B - C
B - D
B - E
C - D
C - E
D - E`,

  'Star S5': `Hub - A
Hub - B
Hub - C
Hub - D
Hub - E`,

  'Wheel W6': `{
  "nodes": [
    {
      "id": "Hub",
      "label": "Hub",
      "group": 0,
      "x": 0,
      "y": 0,
      "pinned": false
    },
    {
      "id": "A",
      "label": "A",
      "group": 0,
      "x": 45,
      "y": -77,
      "pinned": false
    },
    {
      "id": "B",
      "label": "B",
      "group": 0,
      "x": 89,
      "y": 0,
      "pinned": false
    },
    {
      "id": "C",
      "label": "C",
      "group": 0,
      "x": 45,
      "y": 77,
      "pinned": false
    },
    {
      "id": "D",
      "label": "D",
      "group": 0,
      "x": -45,
      "y": 77,
      "pinned": false
    },
    {
      "id": "E",
      "label": "E",
      "group": 0,
      "x": -89,
      "y": 0,
      "pinned": false
    },
    {
      "id": "F",
      "label": "F",
      "group": 0,
      "x": -45,
      "y": -77,
      "pinned": false
    }
  ],
  "links": [
    {
      "source": "Hub",
      "target": "A"
    },
    {
      "source": "Hub",
      "target": "B"
    },
    {
      "source": "Hub",
      "target": "C"
    },
    {
      "source": "Hub",
      "target": "D"
    },
    {
      "source": "Hub",
      "target": "E"
    },
    {
      "source": "Hub",
      "target": "F"
    },
    {
      "source": "A",
      "target": "B"
    },
    {
      "source": "B",
      "target": "C"
    },
    {
      "source": "C",
      "target": "D"
    },
    {
      "source": "D",
      "target": "E"
    },
    {
      "source": "E",
      "target": "F"
    },
    {
      "source": "F",
      "target": "A"
    }
  ]
}`,

  'Bipartite K3,3': `{
  "nodes": [
    {
      "id": "A",
      "label": "A",
      "group": 0,
      "x": 0,
      "y": -90,
      "pinned": false
    },
    {
      "id": "X",
      "label": "X",
      "group": 0,
      "x": 78,
      "y": -45,
      "pinned": false
    },
    {
      "id": "Y",
      "label": "Y",
      "group": 0,
      "x": 78,
      "y": 45,
      "pinned": false
    },
    {
      "id": "Z",
      "label": "Z",
      "group": 0,
      "x": 0,
      "y": 90,
      "pinned": false
    },
    {
      "id": "B",
      "label": "B",
      "group": 0,
      "x": -78,
      "y": 45,
      "pinned": false
    },
    {
      "id": "C",
      "label": "C",
      "group": 0,
      "x": -78,
      "y": -45,
      "pinned": false
    }
  ],
  "links": [
    {
      "source": "A",
      "target": "X"
    },
    {
      "source": "A",
      "target": "Y"
    },
    {
      "source": "A",
      "target": "Z"
    },
    {
      "source": "B",
      "target": "X"
    },
    {
      "source": "B",
      "target": "Y"
    },
    {
      "source": "B",
      "target": "Z"
    },
    {
      "source": "C",
      "target": "X"
    },
    {
      "source": "C",
      "target": "Y"
    },
    {
      "source": "C",
      "target": "Z"
    }
  ]
}`,

  'Grid 3x3': `
  {
  "nodes": [
    {
      "id": "A1",
      "label": "A1",
      "group": 0,
      "x": -88,
      "y": -88,
      "pinned": false
    },
    {
      "id": "A2",
      "label": "A2",
      "group": 0,
      "x": 0,
      "y": -89,
      "pinned": false
    },
    {
      "id": "A3",
      "label": "A3",
      "group": 0,
      "x": 88,
      "y": -88,
      "pinned": false
    },
    {
      "id": "B1",
      "label": "B1",
      "group": 0,
      "x": -89,
      "y": 0,
      "pinned": false
    },
    {
      "id": "B2",
      "label": "B2",
      "group": 0,
      "x": 0,
      "y": 0,
      "pinned": false
    },
    {
      "id": "B3",
      "label": "B3",
      "group": 0,
      "x": 89,
      "y": 0,
      "pinned": false
    },
    {
      "id": "C1",
      "label": "C1",
      "group": 0,
      "x": -88,
      "y": 88,
      "pinned": false
    },
    {
      "id": "C2",
      "label": "C2",
      "group": 0,
      "x": 0,
      "y": 89,
      "pinned": false
    },
    {
      "id": "C3",
      "label": "C3",
      "group": 0,
      "x": 88,
      "y": 88,
      "pinned": false
    }
  ],
  "links": [
    {
      "source": "A1",
      "target": "A2"
    },
    {
      "source": "A2",
      "target": "A3"
    },
    {
      "source": "B1",
      "target": "B2"
    },
    {
      "source": "B2",
      "target": "B3"
    },
    {
      "source": "C1",
      "target": "C2"
    },
    {
      "source": "C2",
      "target": "C3"
    },
    {
      "source": "A1",
      "target": "B1"
    },
    {
      "source": "B1",
      "target": "C1"
    },
    {
      "source": "A2",
      "target": "B2"
    },
    {
      "source": "B2",
      "target": "C2"
    },
    {
      "source": "A3",
      "target": "B3"
    },
    {
      "source": "B3",
      "target": "C3"
    }
  ]
}`,

  'Cube Q3': `{
  "nodes": [
    {
      "id": "000",
      "label": "000",
      "group": 0,
      "x": 32,
      "y": -7,
      "pinned": false
    },
    {
      "id": "001",
      "label": "001",
      "group": 0,
      "x": 32,
      "y": -91,
      "pinned": false
    },
    {
      "id": "010",
      "label": "010",
      "group": 0,
      "x": 90,
      "y": 45,
      "pinned": false
    },
    {
      "id": "100",
      "label": "100",
      "group": 0,
      "x": -67,
      "y": 19,
      "pinned": false
    },
    {
      "id": "011",
      "label": "011",
      "group": 0,
      "x": 86,
      "y": -58,
      "pinned": false
    },
    {
      "id": "101",
      "label": "101",
      "group": 0,
      "x": -69,
      "y": -63,
      "pinned": false
    },
    {
      "id": "110",
      "label": "110",
      "group": 0,
      "x": -8,
      "y": 65,
      "pinned": false
    },
    {
      "id": "111",
      "label": "111",
      "group": 0,
      "x": -11,
      "y": -33,
      "pinned": false
    }
  ],
  "links": [
    {
      "source": "000",
      "target": "001"
    },
    {
      "source": "000",
      "target": "010"
    },
    {
      "source": "000",
      "target": "100"
    },
    {
      "source": "001",
      "target": "011"
    },
    {
      "source": "001",
      "target": "101"
    },
    {
      "source": "010",
      "target": "011"
    },
    {
      "source": "010",
      "target": "110"
    },
    {
      "source": "100",
      "target": "101"
    },
    {
      "source": "100",
      "target": "110"
    },
    {
      "source": "011",
      "target": "111"
    },
    {
      "source": "101",
      "target": "111"
    },
    {
      "source": "110",
      "target": "111"
    }
  ]
}`,

  'Petersen graph': `
{
  "nodes": [
    {
      "id": "1",
      "label": "1",
      "group": 0,
      "x": 2,
      "y": -108,
      "pinned": false
    },
    {
      "id": "2",
      "label": "2",
      "group": 0,
      "x": 97,
      "y": -41,
      "pinned": false
    },
    {
      "id": "3",
      "label": "3",
      "group": 0,
      "x": 40,
      "y": -22,
      "pinned": false
    },
    {
      "id": "4",
      "label": "4",
      "group": 0,
      "x": -33,
      "y": -21,
      "pinned": false
    },
    {
      "id": "5",
      "label": "5",
      "group": 0,
      "x": -92,
      "y": -29,
      "pinned": false
    },
    {
      "id": "6",
      "label": "6",
      "group": 0,
      "x": 5,
      "y": -55,
      "pinned": false
    },
    {
      "id": "7",
      "label": "7",
      "group": 0,
      "x": 60,
      "y": 65,
      "pinned": false
    },
    {
      "id": "8",
      "label": "8",
      "group": 0,
      "x": -32,
      "y": 33,
      "pinned": false
    },
    {
      "id": "9",
      "label": "9",
      "group": 0,
      "x": 37,
      "y": 25,
      "pinned": false
    },
    {
      "id": "10",
      "label": "10",
      "group": 0,
      "x": -35,
      "y": 72,
      "pinned": false
    }
  ],
  "links": [
    {
      "source": "1",
      "target": "2"
    },
    {
      "source": "2",
      "target": "3"
    },
    {
      "source": "3",
      "target": "4"
    },
    {
      "source": "4",
      "target": "5"
    },
    {
      "source": "5",
      "target": "1"
    },
    {
      "source": "1",
      "target": "6"
    },
    {
      "source": "2",
      "target": "7"
    },
    {
      "source": "3",
      "target": "8"
    },
    {
      "source": "4",
      "target": "9"
    },
    {
      "source": "5",
      "target": "10"
    },
    {
      "source": "6",
      "target": "8"
    },
    {
      "source": "8",
      "target": "10"
    },
    {
      "source": "10",
      "target": "7"
    },
    {
      "source": "7",
      "target": "9"
    },
    {
      "source": "9",
      "target": "6"
    }
  ]
}`,

  'Binary tree': `Root :: root
Root -> L
Root -> R
L -> LL
L -> LR
R -> RL
R -> RR`,

  'Directed cycle': `A -> B -> C -> D -> A`,

  'DAG (diamond)': `Start -> A
Start -> B
A -> End
B -> End`,

  'Bidirectional pair': `A -> B
B -> A`,

  'Multigraph (parallel edges)': `A - B | first
A - B | second
A - B | third
B - C
B - C`,

  'Pseudograph (self-loops)': `A - A
A - B
B - B
B - B
B - C`,

  'Königsberg bridges': `# Seven bridges: no walk crosses each exactly once
Island - North
Island - North
Island - South
Island - South
Island - East
North - East
South - East`,
};
