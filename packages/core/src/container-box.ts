import type { DiagramDocument, DiagramNode, ShapeRegistry } from "./model.js";
import { containerHeader } from "./orientation.js";

/** Inner area of a container, title band excluded, for shapes it may hold. */
export function innerBox(
  document: DiagramDocument,
  registry: ShapeRegistry,
  parent: DiagramNode,
) {
  const header = containerHeader(document, registry, parent);
  const left = header.vertical ? 8 : header.size,
    top = header.vertical ? header.size : 8;
  return {
    x: parent.position.x + left,
    y: parent.position.y + top,
    right: parent.position.x + parent.size.width - 8,
    bottom: parent.position.y + parent.size.height - 8,
  };
}
