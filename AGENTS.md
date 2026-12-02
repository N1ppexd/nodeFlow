# AGENTS.md

Reusable TypeScript node-graph editor library (canvas core + thin React wrappers) with a Vite demo app. Two flavours: `NodeGraph` (physics-simulated by default) and `FlowChart` (no physics, layered auto-layout, shapes by node kind). Intended uses: procedural generation, NPC behaviour, tutorial flows, code/system flow design. Git repo (GitHub: N1ppexd/nodeFlow); no `gh` CLI in the dev environment, so open PRs via the compare URL.

## Commands
- `npm run dev` – demo app (Vite). Only one dev server per project is allowed (vite lock); reuse the running one or pass `--bypass-lock`.
- `npm run typecheck` – `tsc --noEmit`
- `npm run build` – library (ES + CJS, multi-entry) + `.d.ts` via `tsconfig.build.json` into `dist/`
- `npm run build:demo` – demo into `dist-demo/`
- Remove `dist` and `dist-demo` after verification builds.
- No test suite. Verify with typecheck, build, and headless Chrome (Playwright Python, `/usr/bin/google-chrome`, `args=['--no-sandbox']`).

## Architecture (`src/`)
- `core/` – DOM-free: `types.ts`, `graph.ts` (`Graph`, `nodeToData`/`linkToData`, JSON deep-clones `data`), `format.ts` (text format), `viewport.ts`.
- `canvas/` – shared by both flavours: `editor.ts` (abstract `Editor`, `NodeShape` strategy with `size/hit/boundary`; overridable hooks `relayout`, `dragStart`, `dragTo`, `doubleClick`, `nodeDoubleClick`, `keyDown`; events `change`, `selection`, `nodeclick`, `contextmenu`), `renderer.ts` (abstract; draws links, subclasses draw nodes), `interaction.ts` (mouse/keyboard), `view.ts` (`mountView`).
- `graph/` – `ForceEditor` (`look` = `{shape, style, color, radiusScale, labels}` read by the renderer each frame; `shape` getter from `shapeFor(kind, radiusScale)`, circle shapes cached per scale), `shape.ts` (circle/box silhouettes, `traceNode`), `ForceRenderer`, `NodeGraph.tsx` (props `nodeShape`, `nodeStyle`, `nodeColor`, `nodeRadiusScale`, `showLabels`). Flowchart shapes are still kind-driven and not configurable.
- `flowchart/` – `FlowEditor`, `flowShape` (box/diamond/pill/parallelogram), `FlowRenderer`, `layout.ts` (layered, `TB`/`LR`), `validate.ts`, `run.ts` (pure `FlowRunner`; `FlowEditor` wraps it with `runStart/runStep/runStop/onRun` and the renderer highlights the path), `FlowChart.tsx`.
- `react/shared.tsx` – `useGraphView`, `graphHandle`, `GraphCanvas`, `GraphProps` (incl. `linkStyle` → `Editor.linkStyle` `{color, width, dashed}`, read by `Renderer.drawLink` every frame; selected/highlight colours override it).
- `common.ts` is the shared public API, re-exported by `graph/index.ts` and `flowchart/index.ts`; `src/index.ts` re-exports both.
- Entry points: `.`, `./graph`, `./flowchart` (see `vite.lib.config.ts` and the `package.json` exports map). Keep chunks separate: flowchart must not pull in physics, force must not pull in layout. Add new public exports to `common.ts` or the flavour's `index.ts`.
- `demo/` – tabs: Node graph, Flowchart, Mind map. The mind map is a `NodeGraph` with `physics={false}`, `directed={false}` and `requireRoot` (library option: `ForceEditor.setRequireRoot`; keeps a `ROOT_KIND` node at all times). The context menu hides root deletion; "Add child" adds a linked node then `arrange('tree')`. In `App.tsx` the `api()` wrapper arranges a tree after `loadText` for any `NodeGraph`: tree if the data has a `ROOT_KIND` node, otherwise `arrange('force')`, then `fitView`. `App.tsx` holds only the graph components, their props/callbacks and the handle refs; UI lives in `demo/components/` (`TopBar`, `ContextMenu`, `LayoutPanel`, `RunPanel`, `SelectedPanel`, `DataPanels`, `NodePopup`, `JsonPanel`, `ui`), tabs/shortcuts in `tabs.ts`, sample text in `examples.ts`, classical graphs in `graph_examples.ts` (`GRAPH_EXAMPLES`, name → text; picked from the Node graph tab's Generate panel dropdown; add entries there). Always-rendered panels must take the ref (or a getter), not `ref.current` captured at render, because the handle is still null on the first render. All demo styles live in `style.css` (design tokens, `.btn`, `.segmented`, `.switch`, `.section`, `.chip`, `.popup`, ...); don't inline styles.

## Data model and conventions
- Node: `id`, `label`, optional `kind`, `weight`, `data` (arbitrary JSON), `x`/`y`, `pinned`. Link: `source`, `target`, `directed`, optional `label`, `weight`.
- Multigraph: `Graph.multi` (set by `ForceEditor`, off for `FlowEditor`) lets `addLink` accept repeated links between a pair and self-links (`A -> A`); otherwise only opposite directed pairs may coexist and self-links are rejected. The default `Editor.linkPoints` draws parallel links as sampled quadratic curves fanned by index (side fixed by node id order, so opposite links separate too) and self-links as a loop above the node (`loopPoints`, bigger per extra loop). Dropping a link drag on its own node creates a self-link where `multi` is on.
- Weights are a node-graph (force) feature only: `Editor.supportsWeights` is false in `FlowEditor`, which strips weights in `loadGraph`; the flowchart renderer never draws them. Weights are edited via `weightSelected()` / W key / `updateNode(id, {weight})`.
- Text format: `A -> B`, `A -> B | label` (label applies to the last link on the line), `A :: kind`, `A = {json}`, weights `A -> B [5]`, `A -> B | Yes [5]`, node `A [3]`. A label that itself ends in `[n]`/`[]` is serialised with a trailing ` []` escape marker. `= {json}` is matched before comment stripping; the pipe regex excludes `:`.
- `FlowEditor.loadGraph` auto-arranges (`TB`) if any node lacks `x`/`y`. `autoLayout` emits `change`; `emitChange` clears validation highlights.
- `Graph.setData` pins nodes that have x/y unless `pinned` is explicit.
- Demo keeps a separate graph per mode for the session (`forceData` / `flowData`; flowchart starts empty); `switchMode` saves the leaving mode's `getData()` and restores the other's. Nothing is carried across modes. Graph kinds are tabs: extend `Mode`, add a `TABS` entry (label, shortcuts) and a `views` entry in `demo/App.tsx`. Shortcuts live in a top-right popover, tabs at top centre, node actions in the right-click menu (`.menu*` in `style.css`).
- Multi-selection: `Selection.nodes` lists every selected node (`node` is the primary one). Ctrl/Meta+click toggles, Ctrl+drag on empty space marquee-selects, Ctrl+A selects all, Esc clears, Delete removes all selected nodes. `onContextMenu(info)` reports `{node, link, x, y, world}`; the browser menu is suppressed only when that listener exists. Handle has `addNodeAt(pos)` and `selectAll()`.
- Callbacks are opt-in props. Library never shows UI by itself (e.g. `onNodeClick(node, {x, y})` only reports; the demo renders the popup). Keep this principle: behaviours the host app didn't ask for must not happen. `onSelectionChange` doesn't re-fire for an already-selected node, hence `onNodeClick` (fires on click, not drag; 4px threshold in `interaction.ts`).

## Gotchas
- React StrictMode double-runs a child's effects but not the parent's, so a parent effect that calls a child's imperative handle after a mode switch can be lost. Prefer declarative data (e.g. loadGraph auto-arrange) over imperative follow-up calls.
- Flowchart links are routed at draw time by `flowchart/route.ts` (`FlowEditor.linkPoints`; detours around padded node boxes, candidates scored by crossings). Links are polylines everywhere: `Editor.linkPoints`/`pickEdge` and the renderer's `linkPath` work on point lists.
- Text format also accepts `<->`, `--` and `,` separators and chains (`A - B - C`); verify example text quickly by running `parseText` through `npx tsx` (delete the temp script afterwards).
- Edit tool: working-tree files have mixed CRLF/LF, so multi-line `old_str` can fail to match; use single-line anchors. Playwright tests: pixel clicks are brittle; derive node positions from the JSON panel/layout. After applying text in flowchart mode, nodes centre around x≈650. The integrated browser tools also work against the running dev server (right-click via `clickElement` button `right`).
- Start long-running servers with the bash tool in async mode; backgrounding with `( ... &)` in a sync call gets killed.

## Roadmap ideas (agreed with the user, not started)
Typed node/edge presets, undo/redo, Mermaid/DOT export, curved edges for opposite arrows, graph-traversal simulation using weights, possibly a Tauri/Electron executable.

## Docs
Update `README.md` (API/props tables) whenever the public API changes.
