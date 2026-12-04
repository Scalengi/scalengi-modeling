import type { ReactNode } from "react";
import type {
  DiagramDocument,
  DiagramNode,
  DiagramEdge,
  ShapeRegistry,
} from "@scalengi/modeling-core";
/** Stable host key within native documents; labels and array order are never identifiers. */
export type ElementReference = {
  documentId: string;
  elementId: string;
  kind: "node" | "edge";
};
export type ElementDecoration = {
  id: string;
  placement: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  content: ReactNode;
};
/** Host-owned, immutable snapshots. Updating one occurrence must notify only its subscribers. */
export type ElementDecorationSource = {
  getSnapshot: (reference: ElementReference) => readonly ElementDecoration[];
  subscribe: (reference: ElementReference, listener: () => void) => () => void;
};
export type ElementPropertiesContext = {
  reference: ElementReference;
  element: DiagramNode | DiagramEdge;
  parentId?: string;
  semanticType?: string;
};
export type ElementPropertiesExtension = (
  context: ElementPropertiesContext,
) => ReactNode;
export function elementContext(
  document: DiagramDocument,
  element: DiagramNode | DiagramEdge,
  registry: ShapeRegistry,
): ElementPropertiesContext {
  const node = "shapeId" in element ? element : undefined;
  return {
    reference: {
      documentId: document.id,
      elementId: element.id,
      kind: node ? "node" : "edge",
    },
    element,
    ...(node?.parentId ? { parentId: node.parentId } : {}),
    ...(node && registry.get(node.shapeId)?.semanticType
      ? { semanticType: registry.get(node.shapeId)!.semanticType }
      : {}),
  };
}
