import { useState } from 'react';
import type { NodeShapeKind, NodeStyle } from '../src';

/** How a NodeGraph draws its nodes. A missing colour means the default, coloured by group. */
export interface NodeAppearance {
  shape: NodeShapeKind;
  style: NodeStyle;
  color: string | undefined;
  radius: number;
  labels: boolean;
}

export function useNodeAppearance(shape: NodeShapeKind) {
  const [appearance, setAppearance] = useState<NodeAppearance>({ shape, style: 'filled', color: undefined, radius: 1, labels: true });
  const update = (patch: Partial<NodeAppearance>) => setAppearance(a => ({ ...a, ...patch }));
  // Spread onto a NodeGraph
  const props = {
    nodeShape: appearance.shape,
    nodeStyle: appearance.style,
    nodeColor: appearance.color,
    nodeRadiusScale: appearance.radius,
    showLabels: appearance.labels,
  };
  return { appearance, update, props };
}
