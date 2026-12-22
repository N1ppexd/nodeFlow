import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { GraphCanvas, graphHandle, useGraphView, type GraphHandle, type GraphProps } from '../../react/shared.js';
import { mountSequence } from '../view.js';

export interface SequenceDiagramProps extends Omit<GraphProps, 'directed'> {
  /** Widest a participant's head grows, in world units, before its title wraps onto more lines. Default 160. */
  nodeMaxWidth?: number;
}

export interface SequenceDiagramHandle extends GraphHandle {
  /** Steps the selected message through call, async and reply, a participant through box and actor, or a fragment through alt, opt, loop and par. */
  cycleKind(): void;
  /** Draws a fragment (`'alt'`, `'opt'`, `'loop'` or `'par'`) around the selected message; `'else'` starts another branch from that message on. `label` is its condition. */
  addFragment(kind?: string, label?: string): void;
}

/** UML sequence diagram: participants with their lifelines, and the messages between them from top to bottom. All positions follow from the order of the data. */
export const SequenceDiagram = forwardRef<SequenceDiagramHandle, SequenceDiagramProps>(function SequenceDiagram(
  { nodeMaxWidth = 160, className, style, ...props }, ref,
) {
  const { canvasRef, viewRef } = useGraphView(canvas => mountSequence(canvas, nodeMaxWidth), { ...props, directed: true });

  useEffect(() => viewRef.current?.editor.setMaxWidth(nodeMaxWidth), [viewRef, nodeMaxWidth]);

  useImperativeHandle(ref, () => {
    const editor = () => viewRef.current!.editor;
    return {
      ...graphHandle(editor),
      cycleKind: () => editor().cycleKind(),
      addFragment: (kind, label) => editor().addFragment(kind, label),
    };
  }, [viewRef]);

  return <GraphCanvas canvasRef={canvasRef} className={className} style={style} theme={props.theme} />;
});
