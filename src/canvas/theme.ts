/** Colours the scene is drawn with. Pass one of the built-in themes, or your own (e.g. `{ ...LIGHT_THEME, background: '#fff' }`). */
export interface Theme {
  /** Canvas background; also behind link labels. */
  background: string;
  /** Titles drawn on filled nodes and the flowchart's data dot. */
  nodeText: string;
  /** Titles drawn above nodes too small to hold them, and on UML containers and actors; UML start, end and fork marks. */
  outsideLabel: string;
  /** Selected link. */
  selected: string;
  /** Text of the selected link. */
  selectedText: string;
  /** Selected node ring, pinned node ring and the links of the hovered or selected node. */
  highlight: string;
  /** Fill of the selected flowchart link's endpoint handles. */
  handle: string;
  /** Link labels and weights on links. */
  linkText: string;
  /** Undirected links. */
  link: string;
  /** Directed links. */
  linkDirected: string;
  /** Links away from the hovered or selected node. */
  linkDimmed: string;
  /** The link being drawn. */
  linking: string;
  /** Outline of nodes in a multi-selection, and the selection box border. */
  group: string;
  /** Selection box fill. */
  marqueeFill: string;
  /** Node weights. */
  weight: string;
  /** Background of notes. */
  note: string;
  /** Outline of notes and the line joining them to their node. */
  noteBorder: string;
  /** Text of notes. */
  noteText: string;
  /** Dashed ring around the root node (node graph). */
  root: string;
  /** Flowchart nodes flagged by validation. */
  flagged: string;
  /** Flowchart run: visited nodes and walked links. */
  visited: string;
  /** Flowchart run: the current node. */
  current: string;
  /** Node colours, picked by the node's group. */
  palette: string[];
  /** Flowchart node colours by kind (`start`, `end`, `decision`, `io`); other kinds use the palette. */
  kinds: Record<string, string>;
  /** UML node colours by kind (e.g. `interface`, `enum`, `actor`); other kinds use the palette. */
  umlKinds: Record<string, string>;
  /** Background of the lists below a UML node's title. */
  compartment: string;
  /** Text of those lists. */
  compartmentText: string;
  /** Background of UML packages, system boundaries, composite states and lanes. */
  container: string;
  /** Their outline. */
  containerBorder: string;
}

/** The default theme: light marks on a dark background. */
export const DARK_THEME: Theme = {
  background: '#14161c',
  nodeText: '#14161c',
  outsideLabel: '#ddd',
  selected: '#ff4d4d',
  selectedText: '#ff9a9a',
  highlight: '#fff',
  handle: '#fff',
  linkText: '#cfd3e0',
  link: '#ffffff40',
  linkDirected: '#ffffff80',
  linkDimmed: '#ffffff15',
  linking: '#7be08c',
  group: '#5ab0ff',
  marqueeFill: '#5ab0ff22',
  weight: '#ffd166',
  note: '#222734',
  noteBorder: '#4d566e',
  noteText: '#dfe3ee',
  root: '#ffd166',
  flagged: '#ff4d4d',
  visited: '#7be08c',
  current: '#ffd166',
  palette: ['#5ab0ff', '#ff7a7a', '#7be08c', '#ffd166', '#c792ea', '#ff9e64'],
  kinds: { start: '#7be08c', end: '#ff7a7a', decision: '#ffd166', io: '#c792ea' },
  umlKinds: {
    interface: '#c792ea', abstract: '#ff9e64', enum: '#ffd166',
    actor: '#ffd166', choice: '#ffd166', decision: '#ffd166', merge: '#ffd166', object: '#c792ea',
  },
  compartment: '#1d222e',
  compartmentText: '#dfe3ee',
  container: '#ffffff0a',
  containerBorder: '#5f6a85',
};

/** Dark marks on a light background. */
export const LIGHT_THEME: Theme = {
  background: '#f5f6f8',
  nodeText: '#fff',
  outsideLabel: '#333a48',
  selected: '#e03131',
  selectedText: '#c92a2a',
  highlight: '#1b1f2a',
  handle: '#fff',
  linkText: '#3b4252',
  link: '#00000040',
  linkDirected: '#00000080',
  linkDimmed: '#00000015',
  linking: '#2f9e44',
  group: '#1c7ed6',
  marqueeFill: '#1c7ed622',
  weight: '#b26a00',
  note: '#ffffff',
  noteBorder: '#aab2c0',
  noteText: '#333a48',
  root: '#b26a00',
  flagged: '#e03131',
  visited: '#2f9e44',
  current: '#b26a00',
  palette: ['#1c7ed6', '#e03131', '#2f9e44', '#b26a00', '#8e44ad', '#d9480f'],
  kinds: { start: '#2f9e44', end: '#e03131', decision: '#b26a00', io: '#8e44ad' },
  umlKinds: {
    interface: '#8e44ad', abstract: '#d9480f', enum: '#b26a00',
    actor: '#b26a00', choice: '#b26a00', decision: '#b26a00', merge: '#b26a00', object: '#8e44ad',
  },
  compartment: '#ffffff',
  compartmentText: '#333a48',
  container: '#00000008',
  containerBorder: '#9aa3b4',
};

/** A built-in theme by name, or a theme of your own. */
export type ThemeOption = 'dark' | 'light' | Theme;

/** The theme an option names; `undefined` gives the default, dark. */
export function resolveTheme(theme: ThemeOption | undefined): Theme {
  return theme === 'light' ? LIGHT_THEME : theme === undefined || theme === 'dark' ? DARK_THEME : theme;
}
