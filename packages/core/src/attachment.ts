import { ModelingError } from "./diagnostics.js";
import type {
  DiagramDocument,
  DiagramNode,
  Point,
  ShapeRegistry,
} from "./model.js";
import { nearestOutlinePoint } from "./routing.js";

/**
 * Attachment: a small shape sits on the outline of another one (its host)
 * and follows it. BPMN uses it for events attached to an activity's
 * boundary; the core only knows geometry and the families a shape accepts.
 */

/** Nodes attached to `hostId`. */
export function attachedTo(
  document: DiagramDocument,
  hostId: string,
): DiagramNode[] {
  return document.nodes.filter((n) => n.attachedToId === hostId);
}

const center = (n: DiagramNode): Point => ({
  x: n.position.x + n.size.width / 2,
  y: n.position.y + n.size.height / 2,
});

type Bounds = { x: number; y: number; width: number; height: number };
/** Nearest point of a rectangular outline, and its distance to `p`. */
function onOutline(bounds: Bounds, p: Point) {
  const point = nearestOutlinePoint({ bounds, outline: "rect" }, p);
  return { point, distance: Math.hypot(p.x - point.x, p.y - point.y) };
}

function accepts(
  registry: ShapeRegistry,
  node: DiagramNode,
  host: DiagramNode,
): boolean {
  const attachment = registry.get(node.shapeId)?.attachment;
  const hostShape = registry.get(host.shapeId);
  return (
    !!attachment &&
    !!hostShape &&
    host.id !== node.id &&
    !host.attachedToId &&
    (attachment.hosts.includes(hostShape.family ?? "") ||
      attachment.hosts.includes(hostShape.id))
  );
}

/** Host whose outline passes under the centre of `node`, if any. */
export function attachmentHostAt(
  document: DiagramDocument,
  registry: ShapeRegistry,
  node: DiagramNode,
): { host: DiagramNode; point: Point } | undefined {
  if (!registry.get(node.shapeId)?.attachment) return undefined;
  const c = center(node);
  // Dropped within half its own size of an outline counts as on the outline.
  const tolerance = Math.max(
    8,
    Math.min(node.size.width, node.size.height) / 2,
  );
  let best: { host: DiagramNode; point: Point; distance: number } | undefined;
  for (const host of document.nodes) {
    if (!accepts(registry, node, host)) continue;
    const near = onOutline({ ...host.position, ...host.size }, c);
    if (near.distance <= tolerance && (!best || near.distance < best.distance))
      best = { host, ...near };
  }
  return best && { host: best.host, point: best.point };
}

/**
 * Attaches `id` to the outline under it, or detaches it when it left every
 * outline. The shape may change to its attached or detached variant, and an
 * attached node shares its host's container.
 */
export function attachNode(
  document: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramDocument {
  const node = document.nodes.find((n) => n.id === id);
  const attachment = node && registry.get(node.shapeId)?.attachment;
  if (!node || !attachment) return document;
  // Something attached to this node cannot itself become attached.
  if (document.nodes.some((n) => n.attachedToId === id)) return document;
  const found = attachmentHostAt(document, registry, node);
  // Switching variant takes the variant's size, around the same centre.
  const resized = (shapeId: string, at: Point) => {
    const size =
      shapeId === node.shapeId
        ? node.size
        : { ...(registry.get(shapeId)?.defaultSize ?? node.size) };
    return {
      shapeId,
      size,
      position: {
        x: Math.round((at.x - size.width / 2) * 100) / 100,
        y: Math.round((at.y - size.height / 2) * 100) / 100,
      },
    };
  };
  let next: DiagramNode;
  if (found) {
    const { parentId: _drop, ...rest } = node;
    next = {
      ...rest,
      ...resized(attachment.attachedShapeId ?? node.shapeId, found.point),
      attachedToId: found.host.id,
      ...(found.host.parentId ? { parentId: found.host.parentId } : {}),
    };
  } else {
    if (!node.attachedToId && !attachment.required) return document;
    const { attachedToId: _drop, ...rest } = node;
    next = {
      ...rest,
      ...resized(attachment.detachedShapeId ?? node.shapeId, center(node)),
    };
  }
  return {
    ...document,
    nodes: document.nodes.map((n) => (n.id === id ? next : n)),
  };
}

/** Keeps attached nodes in the container of their host. */
export function followHostContainer(
  document: DiagramDocument,
  hostId: string,
): DiagramDocument {
  const host = document.nodes.find((n) => n.id === hostId);
  if (!host || !document.nodes.some((n) => n.attachedToId === hostId))
    return document;
  return {
    ...document,
    nodes: document.nodes.map((n) => {
      if (n.attachedToId !== hostId || n.parentId === host.parentId) return n;
      const { parentId: _drop, ...rest } = n;
      return host.parentId ? { ...rest, parentId: host.parentId } : rest;
    }),
  };
}

/** Attached nodes keep their relative place on the outline of a resized host. */
export function reprojectAttached(
  document: DiagramDocument,
  host: DiagramNode,
  previous: { position: Point; size: { width: number; height: number } },
): DiagramDocument {
  if (!document.nodes.some((n) => n.attachedToId === host.id)) return document;
  return {
    ...document,
    nodes: document.nodes.map((n) => {
      if (n.attachedToId !== host.id) return n;
      const c = center(n);
      const rx = (c.x - previous.position.x) / (previous.size.width || 1),
        ry = (c.y - previous.position.y) / (previous.size.height || 1);
      const target = {
        x: host.position.x + rx * host.size.width,
        y: host.position.y + ry * host.size.height,
      };
      const { point } = onOutline({ ...host.position, ...host.size }, target);
      return {
        ...n,
        position: {
          x: Math.round((point.x - n.size.width / 2) * 100) / 100,
          y: Math.round((point.y - n.size.height / 2) * 100) / 100,
        },
      };
    }),
  };
}

/** Structural check, applied with the document validation. */
export function validateAttachments(
  document: DiagramDocument,
  registry: ShapeRegistry,
) {
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  for (const node of document.nodes) {
    if (node.attachedToId === undefined) continue;
    const host = nodes.get(node.attachedToId);
    if (!host || !accepts(registry, node, host))
      throw new ModelingError(
        "core.invalid-attachment",
        "Rattachement invalide",
      );
    if ((node.parentId ?? "") !== (host.parentId ?? ""))
      throw new ModelingError(
        "core.attached-element-shares-its-host-s",
        "Un élément rattaché partage le conteneur de son hôte",
      );
  }
}
