/**
 * What a React Flow change list does to the document: selection, moves and
 * resizes held as a gesture and committed once, removals, alignment guides.
 * Plain functions with explicit inputs; the canvas passes its state in.
 */
import {
  EdgeChangeset,
  NodeChangeset,
  type Edge,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import {
  adoptNode,
  followMovedNodes,
  moveNode,
  removeEdge,
  removeNode,
  resizeContainer,
  type DiagramDocument,
  type DiagramNode,
  type ShapeRegistry,
} from "@scalengi/modeling-core";
import type { Dispatch, SetStateAction } from "react";
import { alignmentSnap, type AlignmentGuide } from "./alignment.js";
import type { CanvasGesture, EmitInteraction } from "./canvas-gesture.js";
import { noticeOf, type CanvasNoticeMessage } from "./canvas-notice.js";
import { ALIGNMENT_SNAP, movedOffsets } from "./canvas-projection.js";
import type { LocalPresence } from "./collaboration.js";
import type { QuickAddHoverStore } from "./hover-zones.js";
import type { CardNode } from "./node.js";

type OnChange = (
  document: DiagramDocument,
  basis?: DiagramDocument,
) => boolean | void;

/** Local selection shared by shapes and links, announced to the host and peers. */
export class CanvasSelection {
  ids: string[] = [];
  cursor: { x: number; y: number } | undefined;
  onPresenceChange?: (presence: LocalPresence) => void;
  onSelectionChange?: (ids: readonly string[]) => void;
  private lastPresence = 0;
  /** Pointer moved over the canvas: announced at most every 50 ms. */
  pointer(at: () => { x: number; y: number }) {
    if (!this.onPresenceChange || performance.now() - this.lastPresence <= 50)
      return;
    this.lastPresence = performance.now();
    this.cursor = at();
    this.announce();
  }
  /** Pointer left the canvas: peers stop showing the cursor. */
  leave() {
    this.cursor = undefined;
    this.announce();
  }
  private announce() {
    this.onPresenceChange?.({
      cursor: this.cursor,
      selectedElementIds: this.ids,
    });
  }
  update(id: string, selected: boolean) {
    this.ids = selected
      ? [...new Set([...this.ids, id])]
      : this.ids.filter((other) => other !== id);
    this.onPresenceChange?.({
      cursor: this.cursor,
      selectedElementIds: this.ids,
    });
    this.onSelectionChange?.([...this.ids]);
  }
}

/** Snaps dragged shapes to nearby edges and centres; the whole selection keeps its layout. */
export function snapToGuides(
  changes: NodeChange<CardNode>[],
  {
    document,
    nodesById,
    zoom,
  }: {
    document: DiagramDocument;
    nodesById: ReadonlyMap<string, DiagramNode>;
    zoom: number;
  },
): { changes: NodeChange<CardNode>[]; guides?: AlignmentGuide[] } {
  const dragged = changes.filter(
    (c): c is Extract<NodeChange<CardNode>, { type: "position" }> =>
      c.type === "position" && !!c.position && c.dragging !== undefined,
  );
  if (!dragged.length) return { changes };
  const absolute = (id: string, position: { x: number; y: number }) => {
    const node = nodesById.get(id);
    const parent = node?.parentId ? nodesById.get(node.parentId) : undefined;
    return {
      x: position.x + (parent?.position.x ?? 0),
      y: position.y + (parent?.position.y ?? 0),
    };
  };
  const moving = dragged.flatMap((c) => {
    const node = nodesById.get(c.id);
    return node ? [{ ...absolute(c.id, c.position!), ...node.size }] : [];
  });
  if (!moving.length) return { changes };
  const ids = new Set(dragged.map((c) => c.id));
  const excluded = new Set(ids);
  for (const node of document.nodes) {
    let parent = node.parentId;
    while (parent && !excluded.has(node.id)) {
      if (ids.has(parent)) excluded.add(node.id);
      parent = nodesById.get(parent)?.parentId;
    }
  }
  for (const node of document.nodes)
    if (node.attachedToId && excluded.has(node.attachedToId))
      excluded.add(node.id);
  const minX = Math.min(...moving.map((b) => b.x)),
    minY = Math.min(...moving.map((b) => b.y));
  const box = {
    x: minX,
    y: minY,
    width: Math.max(...moving.map((b) => b.x + b.width)) - minX,
    height: Math.max(...moving.map((b) => b.y + b.height)) - minY,
  };
  // A pool, lane or group around the moved shapes is their frame, not a
  // neighbour: lining up with its edges or middle draws a stray guide.
  const surrounds = (n: DiagramNode) =>
    n.position.x <= box.x &&
    n.position.y <= box.y &&
    n.position.x + n.size.width >= box.x + box.width &&
    n.position.y + n.size.height >= box.y + box.height;
  const others = document.nodes
    .filter((n) => !excluded.has(n.id) && !surrounds(n))
    .map((n) => ({ ...n.position, ...n.size }));
  const snap = alignmentSnap(box, others, ALIGNMENT_SNAP / zoom);
  const ending = dragged.every((c) => c.dragging === false);
  const guides = ending ? [] : snap.guides;
  if (!snap.dx && !snap.dy) return { changes, guides };
  return {
    guides,
    changes: changes.map((c) =>
      c.type === "position" && c.position && ids.has(c.id)
        ? {
            ...c,
            position: {
              x: c.position.x + snap.dx,
              y: c.position.y + snap.dy,
            },
          }
        : c,
    ),
  };
}

export type NodeChangeContext = {
  document: DiagramDocument;
  registry: ShapeRegistry;
  nodesById: ReadonlyMap<string, DiagramNode>;
  attachedByHost: ReadonlyMap<string, readonly DiagramNode[]>;
  editable: (id: string) => boolean;
  mode: "select" | "pan" | "connect";
  alignmentGuides: boolean;
  zoom: number;
  gesture: CanvasGesture;
  selection: CanvasSelection;
  quickHover: QuickAddHoverStore;
  setNodes: Dispatch<SetStateAction<CardNode[]>>;
  setGuides: (guides: AlignmentGuide[]) => void;
  onChange: OnChange;
  /** Puts the cards back on the document geometry. */
  restore: () => void;
  emit: EmitInteraction;
  setNotice: (message: CanvasNoticeMessage) => void;
  onSelectNode?: (id: string | null) => void;
};

export function applyCanvasNodeChanges(
  incoming: NodeChange<CardNode>[],
  {
    document,
    registry,
    nodesById,
    attachedByHost,
    editable,
    mode,
    alignmentGuides,
    zoom,
    gesture,
    selection,
    quickHover,
    setNodes,
    setGuides,
    onChange,
    restore,
    emit,
    setNotice,
    onSelectNode,
  }: NodeChangeContext,
) {
  const snap = (changes: NodeChange<CardNode>[]) => {
    const snapped = snapToGuides(changes, { document, nodesById, zoom });
    if (snapped.guides) setGuides(snapped.guides);
    return snapped.changes;
  };
  const changes = alignmentGuides ? snap(incoming) : incoming;
  // Shapes attached to a dragged host follow it on screen; the document
  // moves them with the host when the gesture is committed.
  const followers: NodeChange<CardNode>[] = [];
  for (const change of changes) {
    if (change.type !== "position" || !change.position) continue;
    const host = nodesById.get(change.id);
    const hostParent = host?.parentId
      ? nodesById.get(host.parentId)
      : undefined;
    if (!host) continue;
    const dx =
        change.position.x + (hostParent?.position.x ?? 0) - host.position.x,
      dy = change.position.y + (hostParent?.position.y ?? 0) - host.position.y;
    for (const attached of attachedByHost.get(host.id) ?? []) {
      if (
        attached.attachedToId !== host.id ||
        changes.some((c) => c.type === "position" && c.id === attached.id)
      )
        continue;
      const parent = attached.parentId
        ? nodesById.get(attached.parentId)
        : undefined;
      followers.push({
        type: "position",
        id: attached.id,
        position: {
          x: attached.position.x + dx - (parent?.position.x ?? 0),
          y: attached.position.y + dy - (parent?.position.y ?? 0),
        },
      });
    }
  }
  const allowed = changes.filter(
    (c) =>
      c.type === "select" ||
      c.type === "add" ||
      c.type === "replace" ||
      (c.type === "dimensions" && !c.resizing && !gesture.drafts.has(c.id)) ||
      editable(c.id),
  );
  setNodes((previous) =>
    new NodeChangeset<CardNode>([...allowed, ...followers]).applyTo(previous),
  );
  let next = document;
  let ended = false;
  for (const change of allowed) {
    if (change.type === "select") {
      if (!change.selected) quickHover.clear();
      selection.update(change.id, change.selected);
      if (change.selected && mode !== "connect") onSelectNode?.(change.id);
    }
    if (change.type === "position" && change.position) {
      const current = nodesById.get(change.id);
      if (!current) continue;
      const parent = current.parentId
        ? nodesById.get(current.parentId)
        : undefined;
      const position = {
        x: change.position.x + (parent?.position.x ?? 0),
        y: change.position.y + (parent?.position.y ?? 0),
      };
      if (change.dragging !== undefined) {
        gesture.begin(document);
        gesture.draft(change.id, { position });
        if (change.dragging) gesture.active.add(change.id);
        else {
          gesture.active.delete(change.id);
          ended = true;
        }
      } else next = moveNode(next, change.id, position);
    }
    if (
      change.type === "dimensions" &&
      change.dimensions &&
      !gesture.divider &&
      (change.resizing || gesture.drafts.has(change.id))
    ) {
      gesture.draft(change.id, { size: change.dimensions });
      gesture.begin(document, "resize");
      if (change.resizing) gesture.active.add(change.id);
      else {
        gesture.active.delete(change.id);
        ended = true;
      }
    }
    if (change.type === "remove" && next.nodes.some((n) => n.id === change.id))
      next = removeNode(next, change.id);
  }
  if (gesture.active.size) emit("update");
  if (ended && !gesture.active.size && gesture.base) {
    const basis = gesture.base;
    let edited = basis;
    try {
      for (const [id, draft] of gesture.drafts) {
        // An attached shape dragged with its host moves with the host.
        const hostId = basis.nodes.find((n) => n.id === id)?.attachedToId;
        if (draft.position && hostId && gesture.drafts.has(hostId)) continue;
        if (draft.position)
          edited = adoptNode(
            moveNode(edited, id, draft.position),
            registry,
            id,
          );
        if (draft.size)
          edited = resizeContainer(edited, registry, id, draft.size);
      }
      // Bend points follow the moved shapes, measured once on the whole gesture.
      edited = followMovedNodes(
        { ...edited, edges: basis.edges },
        movedOffsets(basis, edited),
      );
      for (const [id] of gesture.drafts) {
        const node = edited.nodes.find((n) => n.id === id);
        if (node)
          gesture.drafts.set(id, {
            position: node.position,
            size: node.size,
          });
      }
      if (onChange(edited, basis) === false) {
        restore();
        emit("cancel", true);
      } else emit("commit", true);
      setNotice("");
    } catch (error) {
      restore();
      setNotice(noticeOf(error, "Geste annulé"));
      emit("cancel", true);
    } finally {
      gesture.finish();
      setGuides([]);
    }
  } else if (next !== document && onChange(next) === false) restore();
}

/**
 * The document without the deleted elements. React Flow announces the links of
 * a deleted shape and the shape itself apart; both would be computed from the
 * same document, and a host that applies them in turn refuses the second. One
 * deletion is one change, undone in one step.
 */
export function deleteElements(
  document: DiagramDocument,
  editable: (id: string) => boolean,
  nodeIds: readonly string[],
  edgeIds: readonly string[],
): DiagramDocument {
  let next = document;
  for (const id of nodeIds)
    // Contents and attached shapes left with a shape deleted before them.
    if (editable(id) && next.nodes.some((n) => n.id === id))
      next = removeNode(next, id);
  for (const id of edgeIds)
    if (editable(id) && next.edges.some((e) => e.id === id))
      next = removeEdge(next, id);
  return next;
}

export type EdgeChangeContext = {
  document: DiagramDocument;
  editable: (id: string) => boolean;
  selection: CanvasSelection;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  onChange: OnChange;
  /** Puts the links back on the document. */
  restore: () => void;
  onSelectEdge?: (id: string) => void;
};

export function applyCanvasEdgeChanges(
  incoming: EdgeChange[],
  {
    document,
    editable,
    selection,
    setEdges,
    onChange,
    restore,
    onSelectEdge,
  }: EdgeChangeContext,
) {
  const changes = incoming.filter((c) => c.type !== "remove" || editable(c.id));
  setEdges((previous) => new EdgeChangeset(changes).applyTo(previous));
  let next = document;
  for (const change of changes) {
    if (change.type === "remove") next = removeEdge(next, change.id);
    if (change.type === "select") {
      selection.update(change.id, change.selected);
      if (change.selected) onSelectEdge?.(change.id);
    }
  }
  if (next !== document && onChange(next) === false) restore();
}
