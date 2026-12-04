import { ModelingError } from "./diagnostics.js";
import type { DiagramDocument, DiagramNode, ShapeRegistry } from "./model.js";
import { attachNode, followHostContainer } from "./attachment.js";
import { containerHeader } from "./orientation.js";
/** Inner area of a container, title band excluded, for shapes it may hold. */
function innerBox(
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
export function descendants(
  document: DiagramDocument,
  id: string,
): Set<string> {
  const result = new Set<string>();
  const children = new Map<string, string[]>();
  for (const node of document.nodes) {
    if (!node.parentId) continue;
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node.id);
    children.set(node.parentId, siblings);
  }
  const queue = [id];
  while (queue.length) {
    const parent = queue.pop();
    for (const child of children.get(parent!) ?? [])
      if (!result.has(child)) {
        result.add(child);
        queue.push(child);
      }
  }
  return result;
}
export function containerFor(
  document: DiagramDocument,
  registry: ShapeRegistry,
  node: DiagramNode,
): DiagramNode | undefined {
  const excluded = descendants(document, node.id);
  excluded.add(node.id);
  return document.nodes
    .filter((parent) => {
      const def = registry.get(parent.shapeId)?.container;
      if (
        !def ||
        excluded.has(parent.id) ||
        !def.accepts.includes(node.shapeId)
      )
        return false;
      const box = innerBox(document, registry, parent);
      return (
        node.position.x >= box.x &&
        node.position.y >= box.y &&
        node.position.x + node.size.width <= box.right &&
        node.position.y + node.size.height <= box.bottom
      );
    })
    .sort(
      (a, b) => a.size.width * a.size.height - b.size.width * b.size.height,
    )[0];
}
export function adoptNode(
  document: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramDocument {
  const node = document.nodes.find((n) => n.id === id);
  if (!node) return document;
  const parent = containerFor(document, registry, node);
  if (!parent && registry.get(node.shapeId)?.requiredParent?.length)
    throw new ModelingError(
      "core.place-this-lane-entirely-inside-pool",
      "Déposez ce couloir entièrement dans une pool.",
    );
  const contained = {
    ...document,
    nodes: document.nodes.map((n) =>
      n.id === id ? withParent(n, parent?.id) : n,
    ),
  };
  // A shape dropped on a host's outline attaches to it; attached shapes
  // follow their host into its new container.
  return followHostContainer(attachNode(contained, registry, id), id);
}
export function validateContainment(
  document: DiagramDocument,
  registry: ShapeRegistry,
) {
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  for (const node of document.nodes) {
    const required = registry.get(node.shapeId)?.requiredParent;
    if (
      required?.length &&
      (!node.parentId ||
        !required.includes(nodes.get(node.parentId)?.shapeId ?? ""))
    )
      throw new ModelingError(
        "core.required-container-missing",
        "Conteneur obligatoire manquant",
      );
    if (!node.parentId) continue;
    const parent = nodes.get(node.parentId);
    if (
      !parent ||
      !registry.get(parent.shapeId)?.container?.accepts.includes(node.shapeId)
    )
      throw new ModelingError("core.invalid-container", "Conteneur invalide");
    const seen = new Set([node.id]);
    let current: DiagramNode | undefined = parent;
    while (current) {
      if (seen.has(current.id))
        throw new ModelingError("core.container-cycle", "Cycle de conteneurs");
      seen.add(current.id);
      current = current.parentId ? nodes.get(current.parentId) : undefined;
    }
  }
}
/** Absolute canonical coordinates; the renderer alone translates them into parent-relative positions. */
export function assignContainer(
  document: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
  parentId?: string,
): DiagramDocument {
  const node = document.nodes.find((n) => n.id === id)!;
  const parent = document.nodes.find((n) => n.id === parentId);
  const box = parent ? innerBox(document, registry, parent) : undefined;
  // Room around the shape: 8 inside the band edge, 8 from the outline.
  const header = parent
    ? containerHeader(document, registry, parent)
    : undefined;
  const startX = box ? box.x + (header?.vertical ? 0 : 8) : 0,
    startY = box ? box.y + (header?.vertical ? 8 : 0) : 0;
  if (
    box &&
    (node.size.width > box.right - startX ||
      node.size.height > box.bottom - startY)
  )
    throw new ModelingError(
      "core.enlarge-container-before-placing-this-element",
      "Agrandissez le conteneur avant d’y placer cet élément.",
    );
  const x = box
    ? Math.max(startX, Math.min(node.position.x, box.right - node.size.width))
    : node.position.x;
  const y = box
    ? Math.max(startY, Math.min(node.position.y, box.bottom - node.size.height))
    : node.position.y;
  const nested = descendants(document, id);
  const next = {
    ...document,
    nodes: document.nodes.map((n) =>
      n.id === id
        ? { ...withParent(n, parentId), position: { x, y } }
        : nested.has(n.id)
          ? {
              ...n,
              position: {
                x: n.position.x + x - node.position.x,
                y: n.position.y + y - node.position.y,
              },
            }
          : n,
    ),
  };
  validateContainment(next, registry);
  return next;
}

function withParent(node: DiagramNode, parentId?: string): DiagramNode {
  const { parentId: previous, ...rest } = node;
  return parentId ? { ...rest, parentId } : rest;
}
