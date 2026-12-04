import type {
  DiagramDocument,
  DiagramNode,
  ShapeDefinition,
  ShapeRegistry,
} from "./model.js";

function verticalBy(
  definition: ShapeDefinition | undefined,
  node: DiagramNode,
): boolean {
  const vertical = definition?.container?.vertical;
  return !!vertical && node.properties[vertical.key] === vertical.value;
}

/**
 * A container laid out vertically draws its title band on top and places its
 * partitions side by side. A partition takes the layout of its parent.
 */
export function isVerticalContainer(
  document: DiagramDocument,
  registry: ShapeRegistry,
  node: DiagramNode,
): boolean {
  const parent = node.parentId
    ? document.nodes.find((n) => n.id === node.parentId)
    : undefined;
  const parentDefinition = parent && registry.get(parent.shapeId);
  if (parent && parentDefinition?.container?.partitionShapeId === node.shapeId)
    return verticalBy(parentDefinition, parent);
  return verticalBy(registry.get(node.shapeId), node);
}

/** Size of a container's title band, on the side its layout puts it. */
export function containerHeader(
  document: DiagramDocument,
  registry: ShapeRegistry,
  node: DiagramNode,
): { size: number; vertical: boolean } {
  const config = registry.get(node.shapeId)?.container;
  const vertical = isVerticalContainer(document, registry, node);
  return {
    vertical,
    size:
      (vertical && config?.vertical
        ? config.vertical.headerSize
        : config?.headerSize) ?? 0,
  };
}

/**
 * Mirrors the whole document across its diagonal: x and y, width and height
 * swap. Applying it twice gives the document back exactly. Vertical
 * containers reuse the horizontal layout rules through it.
 */
export function transposeDocument(document: DiagramDocument): DiagramDocument {
  return {
    ...document,
    nodes: document.nodes.map((n) => ({
      ...n,
      position: { x: n.position.y, y: n.position.x },
      size: { width: n.size.height, height: n.size.width },
      ...(n.labelOffset
        ? { labelOffset: { x: n.labelOffset.y, y: n.labelOffset.x } }
        : {}),
    })),
    edges: document.edges.map((e) => ({
      ...e,
      ...(e.sourceAnchor
        ? { sourceAnchor: { x: e.sourceAnchor.y, y: e.sourceAnchor.x } }
        : {}),
      ...(e.targetAnchor
        ? { targetAnchor: { x: e.targetAnchor.y, y: e.targetAnchor.x } }
        : {}),
      ...(e.waypoints
        ? { waypoints: e.waypoints.map((p) => ({ x: p.y, y: p.x })) }
        : {}),
      ...(e.labelPosition?.offset
        ? {
            labelPosition: {
              ...e.labelPosition,
              offset: {
                x: e.labelPosition.offset.y,
                y: e.labelPosition.offset.x,
              },
            },
          }
        : {}),
    })),
  };
}
