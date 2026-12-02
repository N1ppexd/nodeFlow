import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { GraphCanvas, graphHandle, useGraphView, type GraphHandle, type GraphProps } from '../react/shared';
import { mountNodeGraph } from './view';
import type { Forces } from './simulation';
import type { ArrangeLayout } from './editor';
import type { NodeId } from '../core/types';
import type { NodeShapeKind, NodeStyle } from './shape';

export interface NodeGraphProps extends GraphProps {
  /** Force parameters; any omitted value keeps its default. */
  forces?: Partial<Forces>;
  /** Run the physics simulation. Set to `false` to keep nodes where they are. Default: `true`. */
  physics?: boolean;
  /** Always keep a tree root (kind `root`): deleting it promotes another node, an empty graph gets a new root, and the root can only be moved with `setRoot`. Default: `false`. */
  requireRoot?: boolean;
  /** Node silhouette: `circle` (default; title above the node unless it fits inside), or `box` / `rounded` which grow to hold the title. */
  nodeShape?: NodeShapeKind;
  /** `filled` (default, coloured by group) or `outline` (hollow ring, nothing in the middle). */
  nodeStyle?: NodeStyle;
  /** One CSS colour for all nodes (fill when `filled`, ring when `outline`), e.g. `'#ff4444'` or `'white'`. Default: coloured by `group`. */
  nodeColor?: string;
  /** Multiplier for the circle radius, which otherwise grows with link count. Default: `1`. Ignored by `box` / `rounded`. */
  nodeRadiusScale?: number;
  /** Draw node titles. Default: `true`. */
  showLabels?: boolean;
}

export type NodeGraphHandle = GraphHandle & {
  /** Marks a node as the root for `arrange('tree')` (one at a time, shown with a dashed ring); `null` or the current root clears it. */
  setRoot(id: NodeId | null): void;
  /** Arranges nodes once (works with physics off): 'force' settles the simulation, 'circle' spreads them on a ring, 'tree' lays out a top-down tree/forest. */
  arrange(layout?: ArrangeLayout): void;
};

/** Physics-driven graph: nodes repel, links pull, and the layout settles by itself. */
export const NodeGraph = forwardRef<NodeGraphHandle, NodeGraphProps>(function NodeGraph(
  { forces, physics = true, requireRoot = false, nodeShape = 'circle', nodeStyle = 'filled', nodeColor, nodeRadiusScale = 1, showLabels = true, directed = false, className, style, ...props },
  ref,
) {
  const { canvasRef, viewRef } = useGraphView(mountNodeGraph, { ...props, directed });

  useEffect(() => {
    const editor = viewRef.current?.editor;
    if (editor) editor.look = { shape: nodeShape, style: nodeStyle, color: nodeColor, radiusScale: nodeRadiusScale, labels: showLabels };
  }, [viewRef, nodeShape, nodeStyle, nodeColor, nodeRadiusScale, showLabels]);

  useEffect(() => {
    viewRef.current?.editor.setRequireRoot(requireRoot);
  }, [viewRef, requireRoot]);

  useEffect(() => {
    viewRef.current?.editor.setPhysics(physics);
  }, [viewRef, physics]);

  const { repel, linkDistance, linkStrength, centerStrength } = forces ?? {};
  useEffect(() => {
    const f: Partial<Forces> = {};
    if (repel !== undefined) f.repel = repel;
    if (linkDistance !== undefined) f.linkDistance = linkDistance;
    if (linkStrength !== undefined) f.linkStrength = linkStrength;
    if (centerStrength !== undefined) f.centerStrength = centerStrength;
    viewRef.current?.editor.setForces(f);
  }, [viewRef, repel, linkDistance, linkStrength, centerStrength]);

  useImperativeHandle(ref, () => {
    const editor = () => viewRef.current!.editor;
    return { ...graphHandle(editor), arrange: layout => editor().arrange(layout), setRoot: id => editor().setRoot(id) };
  }, [viewRef]);

  return <GraphCanvas canvasRef={canvasRef} className={className} style={style} />;
});
