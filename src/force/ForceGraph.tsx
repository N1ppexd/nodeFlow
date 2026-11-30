import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { GraphCanvas, graphHandle, useGraphView, type GraphHandle, type GraphProps } from '../react/shared';
import { mountForceGraph } from './view';
import type { Forces } from './simulation';

export interface ForceGraphProps extends GraphProps {
  /** Force parameters; any omitted value keeps its default. */
  forces?: Partial<Forces>;
}

export type ForceGraphHandle = GraphHandle;

/** Physics-driven graph: nodes repel, links pull, and the layout settles by itself. */
export const ForceGraph = forwardRef<ForceGraphHandle, ForceGraphProps>(function ForceGraph(
  { forces, directed = false, className, style, ...props },
  ref,
) {
  const { canvasRef, viewRef } = useGraphView(mountForceGraph, { ...props, directed });

  const { repel, linkDistance, linkStrength, centerStrength } = forces ?? {};
  useEffect(() => {
    const f: Partial<Forces> = {};
    if (repel !== undefined) f.repel = repel;
    if (linkDistance !== undefined) f.linkDistance = linkDistance;
    if (linkStrength !== undefined) f.linkStrength = linkStrength;
    if (centerStrength !== undefined) f.centerStrength = centerStrength;
    viewRef.current?.editor.setForces(f);
  }, [viewRef, repel, linkDistance, linkStrength, centerStrength]);

  useImperativeHandle(ref, () => graphHandle(() => viewRef.current!.editor), [viewRef]);

  return <GraphCanvas canvasRef={canvasRef} className={className} style={style} />;
});
