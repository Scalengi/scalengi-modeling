import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { Edge, EdgeChangeset, NodeChangeset } from "@xyflow/react";
import {
  addNode,
  type DiagramDocument,
  type DiagramNode,
  type Point,
  type ShapeDefinition,
  type ShapeRegistry,
  type Side,
} from "@scalengi/modeling-core";
import type { AlignmentGuide } from "./alignment.js";
import type { CanvasGesture, EmitInteraction } from "./canvas-gesture.js";
import type { CanvasNoticeMessage } from "./canvas-notice.js";
import {
  liftSelectedContainers,
  mergeProjection,
  nodeDepths,
  projectEdges,
  projectNodes,
  withPreviewGeometry,
} from "./canvas-projection.js";
import type { ElementDecorationSource } from "./host-extension.js";
import type { QuickAddHoverStore } from "./hover-zones.js";
import type { ModelingTranslator } from "./i18n.js";
import type { CardNode } from "./node.js";
import {
  applyCanvasEdgeChanges,
  applyCanvasNodeChanges,
  type CanvasSelection,
} from "./node-changes.js";
import { usePartitionGestures } from "./partition-gestures.js";
import type { createRelationMarkers } from "./relation-markers.js";
import type { DropPreview } from "./provider.js";

/** Card standing for a palette shape still being dragged over the canvas. */
const DROP_PREVIEW_ID = "sd-drop-preview";
const NO_IDS: ReadonlySet<string> = new Set();

export type CanvasCardsInput = {
  document: DiagramDocument;
  registry: ShapeRegistry;
  nodesById: ReadonlyMap<string, DiagramNode>;
  attachedByHost: ReadonlyMap<string, readonly DiagramNode[]>;
  partitionIds: ReadonlySet<string>;
  lastPartitionIds: ReadonlySet<string>;
  relationMarkers: ReturnType<typeof createRelationMarkers>;
  mode: "select" | "pan" | "connect";
  editable: (id: string) => boolean;
  t: ModelingTranslator;
  quickAdd: boolean;
  shapes: readonly ShapeDefinition[];
  decorations?: ElementDecorationSource;
  renderShape?: (shape: ShapeDefinition, node: DiagramNode) => ReactNode;
  onAddAdjacent: (id: string, side: Side, shapeId: string) => void;
  startLinkFromGrip: (id: string, event: ReactPointerEvent<Element>) => void;
  onRename: (id: string, label: string, originalLabel: string) => void;
  onMoveLabel: (id: string, offset: Point | null) => void;
  onChange: (
    document: DiagramDocument,
    basis?: DiagramDocument,
  ) => boolean | void;
  setNotice: (message: CanvasNoticeMessage) => void;
  gesture: CanvasGesture;
  emit: EmitInteraction;
  selection: CanvasSelection;
  quickHover: QuickAddHoverStore;
  alignmentGuides: boolean;
  zoom: number;
  setGuides: (guides: AlignmentGuide[]) => void;
  selectedElementIds?: readonly string[];
  onSelectNode?: (id: string | null) => void;
  onSelectEdge?: (id: string) => void;
  dropPreview?: DropPreview | null;
};

/**
 * Cards and links shown by React Flow: the document projection, merged with
 * the geometry of a gesture in progress and the selection, and the handlers
 * that turn React Flow changes into document changes.
 */
export function useCanvasCards({
  document,
  registry,
  nodesById,
  attachedByHost,
  partitionIds,
  lastPartitionIds,
  relationMarkers,
  mode,
  editable,
  t,
  quickAdd,
  shapes,
  decorations,
  renderShape,
  onAddAdjacent,
  startLinkFromGrip,
  onRename,
  onMoveLabel,
  onChange,
  setNotice,
  gesture,
  emit,
  selection,
  quickHover,
  alignmentGuides,
  zoom,
  setGuides,
  selectedElementIds,
  onSelectNode,
  onSelectEdge,
  dropPreview,
}: CanvasCardsInput) {
  const depths = useMemo(
    () => nodeDepths(document.nodes, nodesById),
    [document.nodes, nodesById],
  );
  const lanes = usePartitionGestures({
    document,
    registry,
    gesture,
    emit,
    onChange,
    showGeometry: (preview) =>
      setNodes((previous) =>
        withPreviewGeometry(previous, preview, gesture.drafts),
      ),
    restore: () => setNodes(canonical),
    setNotice,
  });
  const canonical = useMemo<CardNode[]>(
    () =>
      projectNodes({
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
        onStartLink: startLinkFromGrip,
        onRename,
        onMoveLabel,
        lanes,
      }),
    [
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
      startLinkFromGrip,
      onRename,
      onMoveLabel,
      lanes,
    ],
  );
  // Measured geometry and selection are adapter state, never discarded on a document update.
  const [nodes, setNodes] = useState(canonical);
  // The shape as it will be added, drawn by the same card at the same zoom,
  // centred where the pointer will drop it. It takes no input.
  const preview = useMemo<CardNode | null>(() => {
    const shape = dropPreview && registry.get(dropPreview.shapeId);
    if (!dropPreview || !shape) return null;
    const { width, height } = shape.defaultSize;
    let added: DiagramNode | undefined;
    try {
      const next = addNode(document, registry, dropPreview.shapeId, {
        x: dropPreview.at.x - width / 2,
        y: dropPreview.at.y - height / 2,
      });
      const known = new Set(document.nodes.map((n) => n.id));
      added = next.nodes.find((n) => !known.has(n.id));
    } catch {
      return null;
    }
    if (!added) return null;
    const node: DiagramNode = {
      ...added,
      id: DROP_PREVIEW_ID,
      parentId: undefined,
    };
    const [card] = projectNodes({
      document: { ...document, nodes: [node], edges: [] },
      registry,
      nodesById: new Map([[node.id, node]]),
      depths: new Map(),
      partitionIds: NO_IDS,
      lastPartitionIds: NO_IDS,
      mode,
      editable: () => false,
      t,
      quickAdd: false,
      shapes,
      decorations,
      renderShape,
      onAddAdjacent,
      onStartLink: startLinkFromGrip,
      onRename,
      onMoveLabel,
      lanes,
    });
    return card
      ? {
          ...card,
          className: "sd-drop-preview",
          // React Flow sets its own pointer events on each card.
          style: { ...card.style, pointerEvents: "none" },
          draggable: false,
          selectable: false,
          deletable: false,
          focusable: false,
          zIndex: 1000,
        }
      : null;
  }, [
    dropPreview,
    document,
    registry,
    mode,
    t,
    shapes,
    decorations,
    renderShape,
    onAddAdjacent,
    startLinkFromGrip,
    onRename,
    onMoveLabel,
    lanes,
  ]);
  const rendered = useMemo(() => {
    const lifted = liftSelectedContainers(nodes);
    return preview ? [...lifted, preview] : lifted;
  }, [nodes, preview]);
  useEffect(
    () =>
      setNodes((previous) => {
        // A shape that can no longer be edited drops the gesture holding it.
        if (
          [...gesture.active].some(
            (id) => !canonical.some((n) => n.id === id && n.data.editable),
          )
        ) {
          emit("cancel", true);
          gesture.cancel();
        }
        return mergeProjection(previous, canonical, gesture.active);
      }),
    [canonical, gesture, emit],
  );
  const canonicalEdges = useMemo(
    () => projectEdges({ document, registry, relationMarkers, nodesById, t }),
    [document, registry, relationMarkers, nodesById, t],
  );
  const [edges, setEdges] = useState<Edge[]>(canonicalEdges);
  const selectedEdges = edges.filter((edge) => edge.selected);
  const selectedEdge =
    selectedEdges.length === 1 &&
    !nodes.some((node) => node.selected) &&
    selectedEdges[0]!.id;
  // Before the next paint: a link whose draft just ended would otherwise show
  // its previous text or route for one frame.
  useLayoutEffect(
    () =>
      setEdges((previous) => {
        const byId = new Map(previous.map((e) => [e.id, e]));
        return canonicalEdges.map((e) => ({ ...byId.get(e.id), ...e }));
      }),
    [canonicalEdges],
  );
  useEffect(() => {
    if (!selectedElementIds) return;
    quickHover.clear();
    const selected = new Set(selectedElementIds);
    selection.ids = [...selectedElementIds];
    setNodes((previous) =>
      previous.map((node) =>
        node.selected === selected.has(node.id)
          ? node
          : { ...node, selected: selected.has(node.id) },
      ),
    );
    setEdges((previous) =>
      previous.map((edge) =>
        edge.selected === selected.has(edge.id)
          ? edge
          : { ...edge, selected: selected.has(edge.id) },
      ),
    );
  }, [selectedElementIds, quickHover, selection]);
  const onNodesChange = useCallback(
    (incoming: NodeChangeset<CardNode>) =>
      applyCanvasNodeChanges(incoming.toArray(), {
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
        restore: () => setNodes(canonical),
        emit,
        setNotice,
        onSelectNode,
      }),
    [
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
      onChange,
      canonical,
      emit,
      setNotice,
      onSelectNode,
      setGuides,
    ],
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChangeset) =>
      applyCanvasEdgeChanges(changes.toArray(), {
        document,
        editable,
        selection,
        setEdges,
        onChange,
        restore: () => setEdges(canonicalEdges),
        onSelectEdge,
      }),
    [document, editable, selection, onChange, canonicalEdges, onSelectEdge],
  );
  return {
    rendered,
    edges,
    selectedEdge,
    onNodesChange,
    onEdgesChange,
    /** Puts the cards back on the document geometry. */
    restoreNodes: () => setNodes(canonical),
  };
}
