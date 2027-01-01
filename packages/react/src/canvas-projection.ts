/**
 * Pure projection of a document into React Flow nodes and links, and the
 * geometry helpers the canvas shares. No React state: every input is passed
 * in, so the projection can be read and tested without a browser.
 */
import { MarkerType, Position, type Edge } from "@xyflow/react";
import {
  containerHeader,
  resolveShapeAppearance,
  scalengiDesignTokens,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type Point,
  type ShapeDefinition,
  type ShapeRegistry,
  type Side,
} from "@scalengi/modeling-core";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import type { ModelingTranslator } from "./i18n.js";
import { neutralCss, neutralRoles } from "./neutral-theme.js";
import type { CardData, CardNode } from "./node.js";
import type { ElementDecorationSource } from "./host-extension.js";
import type { createRelationMarkers } from "./relation-markers.js";

// MiniMap memoizes its shapes by these callbacks. Recreating them on every
// pointer update repaints the entire minimap, including thousands of
// offscreen shapes.
function minimapStroke(data: CardData) {
  return neutralRoles(data.shape, data.node.style).stroke
    ? neutralCss.stroke
    : resolveShapeAppearance(data.shape, data.node.style).stroke;
}
/** Pools, lanes and group frames surround other shapes. */
function surrounds(shape: ShapeDefinition) {
  return Boolean(shape.container) || shape.visual?.frame === "group";
}
/**
 * A shape is filled with its outline color, so it stays visible at minimap
 * scale. A container only gets a light tint of that color: filled solid, a
 * pool would hide every shape it holds.
 */
export function minimapNodeColor(node: { data: unknown }) {
  const data = node.data as CardData;
  if (!data.shape) return scalengiDesignTokens.edgeColor;
  const stroke = minimapStroke(data);
  return surrounds(data.shape)
    ? `color-mix(in srgb, ${stroke} 8%, transparent)`
    : stroke;
}
/** Containers keep a visible outline; other shapes draw none, as before. */
export function minimapNodeStrokeColor(node: { data: unknown }) {
  const data = node.data as CardData;
  return data.shape && surrounds(data.shape)
    ? minimapStroke(data)
    : "transparent";
}
/** Outline width of containers, in diagram units: still visible once scaled down. */
export const MINIMAP_STROKE_WIDTH = 8;
/** Screen distance, in pixels, inside which a moved shape snaps to an alignment guide. */
export const ALIGNMENT_SNAP = 6;
/** Containers and visual groups sit at this level, behind what they surround. */
export const BACKDROP_Z = 0;
/** Group frames: above lanes (1), below the shapes they surround (3). */
export const GROUP_Z = 2;
/** Lift React Flow adds to a selected node (`elevateNodesOnSelect`). */
export const SELECTED_NODE_LIFT = 1000;

/** Offset of every shape a gesture moved, contents and attached shapes included. */
export function movedOffsets(basis: DiagramDocument, edited: DiagramDocument) {
  const before = new Map(basis.nodes.map((n) => [n.id, n.position]));
  const deltas = new Map<string, { x: number; y: number }>();
  for (const node of edited.nodes) {
    const origin = before.get(node.id);
    if (!origin) continue;
    const delta = {
      x: node.position.x - origin.x,
      y: node.position.y - origin.y,
    };
    if (delta.x || delta.y) deltas.set(node.id, delta);
  }
  return deltas;
}
/** Rounding tolerance for bends drawn exactly on a shape's outline. */
const ENDPOINT_BOX_TOLERANCE = 1;
/** True when a link cannot be seen unless the box around its two shapes is. */
export function staysInEndpointBox(
  edge: DiagramEdge,
  nodesById: ReadonlyMap<string, DiagramNode>,
): boolean {
  if (edge.style?.routing === "default") return false;
  if (edge.sourceNodeId === edge.targetNodeId) return false;
  if (!edge.waypoints?.length) return true;
  const a = nodesById.get(edge.sourceNodeId),
    b = nodesById.get(edge.targetNodeId);
  if (!a || !b) return false;
  const left = Math.min(a.position.x, b.position.x) - ENDPOINT_BOX_TOLERANCE,
    top = Math.min(a.position.y, b.position.y) - ENDPOINT_BOX_TOLERANCE,
    right =
      Math.max(a.position.x + a.size.width, b.position.x + b.size.width) +
      ENDPOINT_BOX_TOLERANCE,
    bottom =
      Math.max(a.position.y + a.size.height, b.position.y + b.size.height) +
      ENDPOINT_BOX_TOLERANCE;
  return edge.waypoints.every(
    (p) => p.x >= left && p.x <= right && p.y >= top && p.y <= bottom,
  );
}
const defaultSides = { source: "right", target: "left" } as const;
/** Associations often sit above or below a flow: take the shortest sides, not the flow direction. */
export function associationSides(
  nodesById: ReadonlyMap<string, DiagramNode>,
  edge: DiagramEdge,
) {
  const find = (id: string) => nodesById.get(id);
  const a = find(edge.sourceNodeId),
    b = find(edge.targetNodeId);
  if (!a || !b) return defaultSides;
  const dx =
      b.position.x + b.size.width / 2 - (a.position.x + a.size.width / 2),
    dy = b.position.y + b.size.height / 2 - (a.position.y + a.size.height / 2);
  if (Math.abs(dy) >= Math.abs(dx))
    return dy >= 0
      ? ({ source: "bottom", target: "top" } as const)
      : ({ source: "top", target: "bottom" } as const);
  return dx >= 0
    ? defaultSides
    : ({ source: "left", target: "right" } as const);
}

/**
 * React Flow culls links by the box around their two shapes. A bend inside
 * that box is drawn whenever the link could be seen; a detour outside it,
 * a curve or a loop could cross the screen with both shapes offscreen.
 * Such a document keeps the full renderer: hiding a link changes its meaning.
 */
export function canCullLinks(
  edges: readonly DiagramEdge[],
  nodesById: ReadonlyMap<string, DiagramNode>,
) {
  return edges.every((edge) => staysInEndpointBox(edge, nodesById));
}

export function attachedByHostOf(nodes: readonly DiagramNode[]) {
  const hosts = new Map<string, DiagramNode[]>();
  for (const node of nodes) {
    if (!node.attachedToId) continue;
    const attached = hosts.get(node.attachedToId) ?? [];
    attached.push(node);
    hosts.set(node.attachedToId, attached);
  }
  return hosts;
}

/** Lanes of every pool, and the last lane of each, which closes the pool. */
export function partitionsOf(
  document: DiagramDocument,
  registry: ShapeRegistry,
  nodesById: ReadonlyMap<string, DiagramNode>,
) {
  const partitionIds = new Set<string>();
  const last = new Map<string, DiagramNode>();
  for (const node of document.nodes) {
    const parent = node.parentId ? nodesById.get(node.parentId) : undefined;
    if (
      !parent ||
      registry.get(parent.shapeId)?.container?.partitionShapeId !== node.shapeId
    )
      continue;
    partitionIds.add(node.id);
    const axis = containerHeader(document, registry, parent).vertical
      ? "x"
      : "y";
    const previous = last.get(parent.id);
    if (!previous || node.position[axis] >= previous.position[axis])
      last.set(parent.id, node);
  }
  return {
    partitionIds,
    lastPartitionIds: new Set([...last.values()].map((node) => node.id)),
  };
}

/** Nesting depth of each shape: containers are drawn before their contents. */
export function nodeDepths(
  nodes: readonly DiagramNode[],
  nodesById: ReadonlyMap<string, DiagramNode>,
) {
  const result = new Map<string, number>();
  for (const node of nodes) {
    const chain: DiagramNode[] = [];
    const seen = new Set<string>();
    let current: DiagramNode | undefined = node;
    while (current && !result.has(current.id) && !seen.has(current.id)) {
      seen.add(current.id);
      chain.push(current);
      current = current.parentId ? nodesById.get(current.parentId) : undefined;
    }
    let depth = current ? (result.get(current.id) ?? -1) : -1;
    for (const ancestor of chain.reverse()) result.set(ancestor.id, ++depth);
  }
  return result;
}

/** Lane commands every lane card receives; see `usePartitionGestures`. */
export type PartitionHandlers = Pick<
  CardData,
  | "onAddPartition"
  | "onPreviewPartition"
  | "onCancelPartition"
  | "onResizePartition"
>;

export type NodeProjection = {
  document: DiagramDocument;
  registry: ShapeRegistry;
  nodesById: ReadonlyMap<string, DiagramNode>;
  depths: ReadonlyMap<string, number>;
  partitionIds: ReadonlySet<string>;
  lastPartitionIds: ReadonlySet<string>;
  mode: "select" | "pan" | "connect";
  editable: (id: string) => boolean;
  t: ModelingTranslator;
  quickAdd: boolean;
  shapes: readonly ShapeDefinition[];
  decorations?: ElementDecorationSource;
  renderShape?: (shape: ShapeDefinition, node: DiagramNode) => ReactNode;
  onAddAdjacent: (id: string, side: Side, shapeId: string) => void;
  onStartLink: (id: string, event: ReactPointerEvent<Element>) => void;
  onRename: (id: string, label: string, originalLabel: string) => void;
  onMoveLabel: (id: string, offset: Point | null) => void;
  lanes: PartitionHandlers;
};

export function projectNodes({
  document,
  registry,
  nodesById,
  depths,
  partitionIds,
  lastPartitionIds,
  mode,
  editable,
  t,
  quickAdd,
  shapes,
  decorations,
  renderShape,
  onAddAdjacent,
  onStartLink,
  onRename,
  onMoveLabel,
  lanes,
}: NodeProjection): CardNode[] {
  const partitionedIds = new Set(
    [...lastPartitionIds].map((id) => nodesById.get(id)?.parentId),
  );
  return [...document.nodes]
    .sort((a, b) => {
      return (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0);
    })
    .map((node) => ({
      id: node.id,
      ariaLabel:
        node.label || t(registry.get(node.shapeId)?.title ?? node.shapeId),
      type: "diagram",
      parentId: node.parentId,
      position: node.parentId
        ? {
            x: node.position.x - nodesById.get(node.parentId)!.position.x,
            y: node.position.y - nodesById.get(node.parentId)!.position.y,
          }
        : node.position,
      draggable:
        editable(node.id) && mode === "select" && !partitionIds.has(node.id),
      deletable: editable(node.id) && !partitionIds.has(node.id),
      // Pools and lanes stay behind everything. A group frame sits above
      // the lanes it may cross, below the shapes it surrounds; shapes
      // attached to an outline stay above their host.
      zIndex: registry.get(node.shapeId)?.container
        ? BACKDROP_Z
        : registry.get(node.shapeId)?.visual?.frame === "group"
          ? GROUP_Z
          : node.attachedToId
            ? 4
            : 3,
      width: node.size.width,
      height: node.size.height,
      measured: { width: node.size.width, height: node.size.height },
      // Declared geometry keeps offscreen endpoints and viewport requests
      // available before their DOM has ever been mounted.
      handles: partitionIds.has(node.id)
        ? []
        : [
            {
              id: "top",
              type: "source",
              position: Position.Top,
              x: node.size.width / 2,
              y: 0,
              width: 0,
              height: 0,
            },
            {
              id: "right",
              type: "source",
              position: Position.Right,
              x: node.size.width,
              y: node.size.height / 2,
              width: 0,
              height: 0,
            },
            {
              id: "bottom",
              type: "source",
              position: Position.Bottom,
              x: node.size.width / 2,
              y: node.size.height,
              width: 0,
              height: 0,
            },
            {
              id: "left",
              type: "source",
              position: Position.Left,
              x: 0,
              y: node.size.height / 2,
              width: 0,
              height: 0,
            },
          ],
      style: { width: node.size.width, height: node.size.height },
      data: {
        documentId: document.id,
        ...(decorations ? { decorations } : {}),
        node,
        quickAdd,
        editable: editable(node.id),
        shape: registry.get(node.shapeId)!,
        shapes,
        onAddAdjacent,
        onStartLink,
        onRename,
        onMoveLabel,
        partition: partitionIds.has(node.id),
        partitioned: partitionedIds.has(node.id),
        ...(registry.get(node.shapeId)?.container
          ? (({ size, vertical }) => ({ headerSize: size, vertical }))(
              containerHeader(document, registry, node),
            )
          : {}),
        partitionLast:
          partitionIds.has(node.id) && lastPartitionIds.has(node.id),
        ...lanes,
        customContent: renderShape?.(registry.get(node.shapeId)!, node),
      },
    }));
}

export function projectEdges({
  document,
  registry,
  relationMarkers,
  nodesById,
  t,
}: {
  document: DiagramDocument;
  registry: ShapeRegistry;
  relationMarkers: ReturnType<typeof createRelationMarkers>;
  nodesById: ReadonlyMap<string, DiagramNode>;
  t: ModelingTranslator;
}): Edge[] {
  return document.edges.map((edge) => {
    const markers = relationMarkers.edges.get(edge.id)!;
    const visual = markers.visual;
    const sides = associationSides(nodesById, edge);
    return {
      id: edge.id,
      ariaLabel:
        edge.label ||
        t("Lien de {0} vers {1}", {
          0:
            nodesById.get(edge.sourceNodeId)?.label ||
            t(
              registry.get(nodesById.get(edge.sourceNodeId)?.shapeId ?? "")
                ?.title ?? "",
            ),
          1:
            nodesById.get(edge.targetNodeId)?.label ||
            t(
              registry.get(nodesById.get(edge.targetNodeId)?.shapeId ?? "")
                ?.title ?? "",
            ),
        }),
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      // Handles only satisfy the renderer; the link route ignores them.
      sourceHandle: sides.source,
      targetHandle: sides.target,
      label: visual?.keyword
        ? `«${visual.keyword}»${edge.label ? ` ${edge.label}` : ""}`
        : edge.label,
      type: "link",
      data: { edge, endLabels: visual?.endLabels },
      animated: edge.style?.animated ?? false,
      markerStart: visual?.start ? markers.start : undefined,
      markerEnd:
        visual?.end === "none"
          ? undefined
          : visual?.end
            ? markers.end
            : {
                type: MarkerType.ArrowClosed,
                color:
                  edge.style?.stroke ??
                  `var(--sd-edge-stroke, ${scalengiDesignTokens.edgeColor})`,
              },
      style: {
        stroke:
          edge.style?.stroke ??
          `var(--sd-edge-stroke, ${scalengiDesignTokens.edgeColor})`,
        strokeWidth: edge.style?.strokeWidth ?? scalengiDesignTokens.edgeWidth,
        strokeDasharray:
          visual?.line === "dashed"
            ? "5 4"
            : visual?.line === "dotted"
              ? "2 4"
              : visual?.line === "solid"
                ? undefined
                : edge.style?.dashed
                  ? "5 4"
                  : undefined,
        opacity: edge.style?.opacity ?? 1,
      },
      labelBgStyle: {
        fill: "var(--modeling-label-surface, #ffffff)",
        fillOpacity: 0.94,
      },
      labelBgPadding: [7, 4] as [number, number],
      labelBgBorderRadius: 6,
      labelStyle: {
        fill: edge.style?.textColor ?? scalengiDesignTokens.ink,
        fontSize: edge.style?.fontSize ?? 11.5,
        fontWeight: edge.style?.bold ? 700 : 400,
      },
    };
  });
}

/** A selected container stays behind its contents and the links crossing it. */
export function liftSelectedContainers(nodes: readonly CardNode[]) {
  return nodes.map((n) =>
    n.selected && (n.zIndex === BACKDROP_Z || n.zIndex === GROUP_Z)
      ? { ...n, zIndex: BACKDROP_Z - SELECTED_NODE_LIFT }
      : n,
  );
}

/**
 * New projection merged into the shown cards: measured state and selection
 * are kept, and a shape in an active gesture keeps its previewed geometry.
 */
export function mergeProjection(
  previous: readonly CardNode[],
  canonical: readonly CardNode[],
  active: ReadonlySet<string>,
): CardNode[] {
  const byId = new Map(previous.map((n) => [n.id, n]));
  return canonical.map((n) => {
    const previousNode = byId.get(n.id);
    return active.has(n.id) && previousNode
      ? {
          ...previousNode,
          ...n,
          position: previousNode.position,
          width: previousNode.width,
          height: previousNode.height,
          style: previousNode.style,
        }
      : { ...previousNode, ...n };
  });
}

/** Shows a previewed geometry for the drafted shapes without touching the document. */
export function withPreviewGeometry(
  previous: readonly CardNode[],
  preview: DiagramDocument,
  drafted: { has: (id: string) => boolean },
): CardNode[] {
  const byId = new Map(preview.nodes.map((n) => [n.id, n]));
  return previous.map((n) => {
    if (!drafted.has(n.id)) return n;
    const next = byId.get(n.id)!;
    const parent = next.parentId ? byId.get(next.parentId) : undefined;
    return {
      ...n,
      position: parent
        ? {
            x: next.position.x - parent.position.x,
            y: next.position.y - parent.position.y,
          }
        : next.position,
      width: next.size.width,
      height: next.size.height,
      style: { ...n.style, ...next.size },
      data: { ...n.data, node: next },
    };
  });
}
