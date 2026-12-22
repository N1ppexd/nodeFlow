import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { GraphCanvas, graphHandle, useGraphView, type GraphHandle, type GraphProps } from '../react/shared.js';
import type { RunState } from './run.js';
import type { FlowDirection } from '../routed/layout.js';
import type { FlowIssue } from './validate.js';
import { DEFAULT_MAX_WIDTH } from './shape.js';
import { mountFlowchart } from './view.js';

export interface FlowChartProps extends GraphProps {
  /** Dragged nodes snap to this grid size; 0 turns snapping off. Default 10. */
  grid?: number;
  /** Widest a node grows, in world units, before its title wraps onto more lines. Default 200. Changing it doesn't move nodes. */
  nodeMaxWidth?: number;
  /** Called when a run starts, steps or stops (see `run` on the ref). Gives the current node with its `data`. */
  onRunChange?: (state: RunState) => void;
}

export interface FlowChartHandle extends GraphHandle {
  /** Arranges nodes in layers following link direction: 'TB' (top to bottom) or 'LR' (left to right). */
  autoLayout(direction?: FlowDirection): void;
  /** Steps the selected node through process, start, end, decision and io. */
  cycleKind(): void;
  /** Recalculates the selected link's route, discarding manual bends and attachment sides. */
  resetSelectedRoute(): void;
  /** Checks the chart for problems and highlights the offending nodes until the next edit. */
  validate(): FlowIssue[];
  clearIssues(): void;
  /** Starts a run at the start node, highlighting the path walked. Any edit ends it. */
  runStart(): RunState;
  /** Moves the run one node on (starting it if needed). At a fork pass the target id or link label to pick a branch. */
  runStep(choice?: string | number): RunState;
  runStop(): RunState;
}

/** Flowchart: no physics, nodes stay where placed; shaped boxes, labelled links, snapping, auto-layout, validation. */
export const FlowChart = forwardRef<FlowChartHandle, FlowChartProps>(function FlowChart(
  { grid = 10, nodeMaxWidth = DEFAULT_MAX_WIDTH, directed = true, onRunChange, className, style, ...props },
  ref,
) {
  const { canvasRef, viewRef } = useGraphView(canvas => mountFlowchart(canvas, nodeMaxWidth), { ...props, directed });

  const onRun = useRef(onRunChange);
  onRun.current = onRunChange;
  useEffect(() => viewRef.current?.editor.onRun(s => onRun.current?.(s)), [viewRef]);

  useEffect(() => viewRef.current?.editor.setMaxWidth(nodeMaxWidth), [viewRef, nodeMaxWidth]);

  useEffect(() => {
    if (viewRef.current) viewRef.current.editor.grid = grid;
  }, [viewRef, grid]);

  useImperativeHandle(ref, () => {
    const editor = () => viewRef.current!.editor;
    return {
      ...graphHandle(editor),
      autoLayout: direction => editor().autoLayout(direction),
      cycleKind: () => editor().cycleKind(),
      resetSelectedRoute: () => editor().resetSelectedRoute(),
      validate: () => editor().validate(),
      clearIssues: () => editor().clearIssues(),
      runStart: () => editor().runStart(),
      runStep: choice => editor().runStep(choice),
      runStop: () => editor().runStop(),
    };
  }, [viewRef]);

  return <GraphCanvas canvasRef={canvasRef} className={className} style={style} theme={props.theme} />;
});
