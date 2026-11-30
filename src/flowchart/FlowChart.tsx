import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { GraphCanvas, graphHandle, useGraphView, type GraphHandle, type GraphProps } from '../react/shared';
import type { FlowDirection } from './layout';
import type { FlowIssue } from './validate';
import { mountFlowchart } from './view';

export interface FlowChartProps extends GraphProps {
  /** Dragged nodes snap to this grid size; 0 turns snapping off. Default 10. */
  grid?: number;
}

export interface FlowChartHandle extends GraphHandle {
  /** Arranges nodes in layers following link direction: 'TB' (top to bottom) or 'LR' (left to right). */
  autoLayout(direction?: FlowDirection): void;
  /** Steps the selected node through process, start, end, decision and io. */
  cycleKind(): void;
  /** Checks the chart for problems and highlights the offending nodes until the next edit. */
  validate(): FlowIssue[];
  clearIssues(): void;
}

/** Flowchart: no physics, nodes stay where placed; shaped boxes, labelled links, snapping, auto-layout, validation. */
export const FlowChart = forwardRef<FlowChartHandle, FlowChartProps>(function FlowChart(
  { grid = 10, directed = true, className, style, ...props },
  ref,
) {
  const { canvasRef, viewRef } = useGraphView(mountFlowchart, { ...props, directed });

  useEffect(() => {
    if (viewRef.current) viewRef.current.editor.grid = grid;
  }, [viewRef, grid]);

  useImperativeHandle(ref, () => {
    const editor = () => viewRef.current!.editor;
    return {
      ...graphHandle(editor),
      autoLayout: direction => editor().autoLayout(direction),
      cycleKind: () => editor().cycleKind(),
      validate: () => editor().validate(),
      clearIssues: () => editor().clearIssues(),
    };
  }, [viewRef]);

  return <GraphCanvas canvasRef={canvasRef} className={className} style={style} />;
});
