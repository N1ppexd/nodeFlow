# AGENTS.md

Reusable TypeScript node-graph editor library (canvas core + thin React wrappers) with a Vite demo app. Two flavours: `ForceGraph` (physics-simulated) and `FlowChart` (no physics, layered auto-layout, shapes by node kind). Intended uses: procedural generation, NPC behaviour, tutorial flows, code/system flow design. Not a git repo.

## Commands
- `npm run dev` – demo app (Vite). Only one dev server per project is allowed (vite lock); reuse the running one or pass `--bypass-lock`.
- `npm run typecheck` – `tsc --noEmit`
- `npm run build` – library (ES + CJS, multi-entry) + `.d.ts` via `tsconfig.build.json` into `dist/`
- `npm run build:demo` – demo into `dist-demo/`
- Remove `dist` and `dist-demo` after verification builds.
- No test suite. Verify with typecheck, build, and headless Chrome (Playwright Python, `/usr/bin/google-chrome`, `args=['--no-sandbox']`).

## Architecture (`src/`)
- `core/` – DOM-free: `types.ts`, `graph.ts` (`Graph`, `nodeToData`/`linkToData`, JSON deep-clones `data`), `format.ts` (text format), `viewport.ts`.
- `canvas/` – shared by both flavours: `editor.ts` (abstract `Editor`, `NodeShape` strategy with `size/hit/boundary`; overridable hooks `relayout`, `dragStart`, `dragTo`, `doubleClick`, `nodeDoubleClick`, `keyDown`; events `change`, `selection`, `nodeclick`), `renderer.ts` (abstract; draws links, subclasses draw nodes), `interaction.ts` (mouse/keyboard), `view.ts` (`mountView`).
- `force/` – `ForceEditor`, circle shape, `ForceRenderer`, `ForceGraph.tsx`.
- `flowchart/` – `FlowEditor`, `flowShape` (box/diamond/pill/parallelogram), `FlowRenderer`, `layout.ts` (layered, `TB`/`LR`), `validate.ts`, `run.ts` (pure `FlowRunner`; `FlowEditor` wraps it with `runStart/runStep/runStop/onRun` and the renderer highlights the path), `FlowChart.tsx`.
- `react/shared.tsx` – `useGraphView`, `graphHandle`, `GraphCanvas`, `GraphProps`.
- `common.ts` is the shared public API, re-exported by `force/index.ts` and `flowchart/index.ts`; `src/index.ts` re-exports both.
- Entry points: `.`, `./force`, `./flowchart` (see `vite.lib.config.ts` and the `package.json` exports map). Keep chunks separate: flowchart must not pull in physics, force must not pull in layout. Add new public exports to `common.ts` or the flavour's `index.ts`.
- `demo/` – `App.tsx` + `style.css`. All demo styles live in `style.css` (design tokens, `.btn`, `.segmented`, `.switch`, `.section`, `.chip`, `.popup`, ...); don't inline styles.

## Data model and conventions
- Node: `id`, `label`, optional `kind`, `data` (arbitrary JSON), `x`/`y`, `pinned`. Link: `source`, `target`, `directed`, optional `label`.
- Text format: `A -> B`, `A -> B | label` (label applies to the last link on the line), `A :: kind`, `A = {json}`. `= {json}` is matched before comment stripping; the pipe regex excludes `:`.
- `FlowEditor.loadGraph` auto-arranges (`TB`) if any node lacks `x`/`y`. `autoLayout` emits `change`; `emitChange` clears validation highlights.
- `Graph.setData` pins nodes that have x/y unless `pinned` is explicit.
- Demo mode switching swaps components and carries data via `getData()`, stripping `x`/`y`/`pinned` when entering flowchart.
- Callbacks are opt-in props. Library never shows UI by itself (e.g. `onNodeClick(node, {x, y})` only reports; the demo renders the popup). Keep this principle: behaviours the host app didn't ask for must not happen. `onSelectionChange` doesn't re-fire for an already-selected node, hence `onNodeClick` (fires on click, not drag; 4px threshold in `interaction.ts`).

## Gotchas
- React StrictMode double-runs a child's effects but not the parent's, so a parent effect that calls a child's imperative handle after a mode switch can be lost. Prefer declarative data (e.g. loadGraph auto-arrange) over imperative follow-up calls.
- Flowchart links are straight lines; links skipping layers can cross intermediate nodes. Fixing requires dummy-node edge routing (not built).
- Playwright tests: pixel clicks are brittle; derive node positions from the JSON panel/layout. After applying text in flowchart mode, nodes centre around x≈650.
- Start long-running servers with the bash tool in async mode; backgrounding with `( ... &)` in a sync call gets killed.

## Roadmap ideas (agreed with the user, not started)
Edge routing for long flowchart links, typed node/edge presets, undo/redo, Mermaid/DOT export, curved edges for opposite arrows, possibly a Tauri/Electron executable.

## Docs
Update `README.md` (API/props tables) whenever the public API changes.
