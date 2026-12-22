import { forwardRef, useEffect, useImperativeHandle, type ForwardRefExoticComponent, type RefAttributes } from 'react';
import type { NodeId } from '../core/types.js';
import { GraphCanvas, graphHandle, useGraphView, type GraphHandle, type GraphProps } from '../react/shared.js';
import type { FlowDirection } from '../routed/layout.js';
import { NOTATIONS, type UmlGraphType } from './notation.js';
import { DEFAULT_MAX_WIDTH } from './shape.js';
import { mountUml } from './view.js';

export interface UmlDiagramProps extends GraphProps {
  /** Dragged nodes snap to this grid size; 0 turns snapping off. Default 10. */
  grid?: number;
  /** Widest a node grows, in world units, before its text wraps onto more lines. Default 260. Changing it doesn't move nodes. */
  nodeMaxWidth?: number;
}

export interface UmlDiagramHandle extends GraphHandle {
  /** Arranges the diagram in layers: 'TB' (top to bottom) or 'LR' (left to right). Without a direction, the usual one for the type of diagram. */
  autoLayout(direction?: FlowDirection): void;
  /** Steps the selected node, or else the selected link, through the kinds this type of diagram knows. */
  cycleKind(): void;
  /** Adds a line below the selected node's title (an attribute, operation, enum value or state action); prompts when no text is given. */
  addMember(text?: string): void;
  /** Changes one of a node's member lines (`index` = its place in the node's `members`); prompts when no text is given, and an empty text removes the line. */
  editMember(node: NodeId, index: number, text?: string): void;
  /** Recalculates the selected link's route, discarding manual bends and attachment points. */
  resetSelectedRoute(): void;
}

export type UmlDiagramComponent = ForwardRefExoticComponent<UmlDiagramProps & RefAttributes<UmlDiagramHandle>>;

function umlDiagram(type: UmlGraphType, name: string): UmlDiagramComponent {
  const Diagram = forwardRef<UmlDiagramHandle, UmlDiagramProps>(function UmlDiagram(
    { grid = 10, nodeMaxWidth = DEFAULT_MAX_WIDTH, directed = NOTATIONS[type].directed, className, style, ...props }, ref,
  ) {
    const { canvasRef, viewRef } = useGraphView(canvas => mountUml(canvas, type, nodeMaxWidth), { ...props, directed });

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
        addMember: text => editor().addMember(text),
        editMember: (node, index, text) => editor().editMember(node, index, text),
        resetSelectedRoute: () => editor().resetSelectedRoute(),
      };
    }, [viewRef]);

    return <GraphCanvas canvasRef={canvasRef} className={className} style={style} theme={props.theme} />;
  });
  Diagram.displayName = name;
  return Diagram;
}

/** UML class diagram: classes with their attributes and operations, joined by inheritance, composition and other relationships. */
export const ClassDiagram: UmlDiagramComponent = /* @__PURE__ */ umlDiagram('class', 'ClassDiagram');

/** UML use case diagram: actors, and the use cases of a system that they take part in. */
export const UseCaseDiagram: UmlDiagramComponent = /* @__PURE__ */ umlDiagram('usecase', 'UseCaseDiagram');

/** UML state diagram: states, which can hold other states, and the transitions between them. */
export const StateDiagram: UmlDiagramComponent = /* @__PURE__ */ umlDiagram('state', 'StateDiagram');

/** UML activity diagram: actions, decisions and parallel branches, optionally sorted into swimlanes. */
export const ActivityDiagram: UmlDiagramComponent = /* @__PURE__ */ umlDiagram('activity', 'ActivityDiagram');
