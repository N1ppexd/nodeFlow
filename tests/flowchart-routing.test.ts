import { FlowEditor } from '../src/flowchart/editor';
import type { GraphLink } from '../src/core/types';

Object.defineProperty(globalThis, 'document', {
  value: { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 30 }) }) }) },
});

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function setup(): { editor: FlowEditor; link: GraphLink } {
  const editor = new FlowEditor();
  editor.loadGraph({
    nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 300, y: 200 }],
    links: [{ source: 'a', target: 'b', waypoints: [
      { x: 100, y: 0 }, { x: 100, y: 100 },
      { x: 300, y: 100 }, { x: 300, y: 180 },
    ] }],
  });
  return { editor, link: editor.graph.links[0] };
}

function assertOrthogonal(editor: FlowEditor, link: GraphLink): void {
  const points = editor.linkPoints(link);
  for (let i = 1; i < points.length; i++) {
    assert(points[i - 1].x === points[i].x || points[i - 1].y === points[i].y,
      `Diagonal route: ${JSON.stringify(points)}`);
  }
}

{
  const editor = new FlowEditor();
  editor.loadGraph({
    nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 300, y: 0 }],
    links: [{ source: 'a', target: 'b' }],
  });
  editor.linkPoints(editor.graph.links[0]);
  editor.loadGraph({
    nodes: [{ id: 'a', x: 0, y: 100 }, { id: 'b', x: 300, y: 100 }],
    links: [{ source: 'a', target: 'b' }],
  });
  const link = editor.graph.links[0];
  const points = editor.linkPoints(link);
  assert(points[0].x === link.s.x && points[0].y === link.s.y
    && points.at(-1)?.x === link.t.x && points.at(-1)?.y === link.t.y,
    'Reloaded graph route used stale node references');
}

{
  const { editor, link } = setup();
  const original = JSON.stringify(link.waypoints);
  editor.dragStart(link.s);
  for (let i = 1; i <= 10; i++) editor.dragTo(link.s, i * 10, i * 10);
  const stepped = JSON.stringify(link.waypoints);
  editor.dragTo(link.s, 0, 0);
  assert(JSON.stringify(link.waypoints) === original, 'Returning a node to its starting point changed its route');
  editor.dragTo(link.s, 100, 100);
  assert(JSON.stringify(link.waypoints) === stepped, 'Route depends on the number of pointer movements');
  editor.dragEnd();
}

{
  const { editor, link } = setup();
  editor.dragTo(link.s, 30, 40);
  assert(!!link.waypoints?.some(p => p.x === 100 && p.y === 100), 'Moving the source discarded the distant bend');
  assertOrthogonal(editor, link);
  editor.dragTo(link.t, 350, 240);
  assert(!!link.waypoints?.some(p => p.x === 100 && p.y === 100), 'Moving the target discarded the distant bend');
  assertOrthogonal(editor, link);
  const restored = new FlowEditor();
  restored.loadGraph(editor.graph.toData());
  assertOrthogonal(restored, restored.graph.links[0]);
}

{
  const { editor, link } = setup();
  editor.select(null, link);
  const tip = editor.shape.boundary(link.t, 300, 180);
  assert(editor.linkHandleDragStart(tip.x, tip.y), 'Target handle not selectable');
  editor.linkDragTo(400, 200);
  editor.linkDragEnd();
  let points = editor.linkPoints(link);
  assert(points[points.length - 2].x > link.t.x && points[points.length - 2].y === link.t.y,
    `Target did not attach on the right: ${JSON.stringify(points)}`);
  assertOrthogonal(editor, link);

  const source = editor.shape.boundary(link.s, points[1].x, points[1].y);
  assert(editor.linkHandleDragStart(source.x, source.y), 'Source handle not selectable');
  editor.linkDragTo(0, -100);
  editor.linkDragEnd();
  points = editor.linkPoints(link);
  assert(points[1].x === link.s.x && points[1].y < link.s.y,
    `Source did not attach on top: ${JSON.stringify(points)}`);
  assert(points[2].x !== points[1].x || points[2].y < points[1].y,
    `Source attachment immediately reverses into the node: ${JSON.stringify(points)}`);
  assertOrthogonal(editor, link);
  editor.dragStart(link.s);
  for (let i = 1; i <= 10; i++) editor.dragTo(link.s, i * 10, i * 10);
  editor.dragEnd();
  points = editor.linkPoints(link);
  assert(points[1].x === link.s.x && points[1].y < link.s.y, 'Node movement lost the selected attachment side');
  assertOrthogonal(editor, link);
}

{
  const editor = new FlowEditor();
  editor.loadGraph({
    nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 300, y: 0 }],
    links: [{ source: 'a', target: 'b' }],
  });
  const link = editor.graph.links[0];
  editor.select(null, link);
  const points = editor.linkPoints(link);
  const tip = editor.shape.boundary(link.t, points[points.length - 2].x, points[points.length - 2].y);
  assert(editor.linkHandleDragStart(tip.x, tip.y), 'Automatic route handle not selectable');
  editor.linkDragTo(300, -100);
  editor.linkDragEnd();
  assertOrthogonal(editor, link);
  assert(editor.linkPoints(link).at(-2)!.y < link.t.y, 'Automatic straight link did not attach on top');
  const restored = new FlowEditor();
  restored.loadGraph(editor.graph.toData());
  assertOrthogonal(restored, restored.graph.links[0]);
}

{
  const { editor, link } = setup();
  editor.select(null, link);
  let changes = 0;
  editor.on('change', () => { changes++; });
  editor.readOnly = true;
  editor.resetSelectedRoute();
  assert(!!link.waypoints && changes === 0, 'Read-only refresh modified the route');
  editor.readOnly = false;
  editor.resetSelectedRoute();
  assert(link.waypoints === undefined && changes === 1, 'Refresh did not clear the manual route and notify listeners');
  const automatic = editor.linkPoints(link);
  assertOrthogonal(editor, link);
  assert(editor.linkPoints(link) === automatic, 'Expected the automatic route to be cached');
  editor.resetSelectedRoute();
  assert(editor.linkPoints(link) !== automatic && changes === 1, 'Refresh did not recalculate the automatic route');
}

console.log('Flowchart route movement and attachment tests passed.');
