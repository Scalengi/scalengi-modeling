import {
  attachedByHostOf,
  minimapNodeColor,
  minimapNodeStrokeColor,
  MINIMAP_STROKE_WIDTH,
  partitionsOf,
  canCullLinks,
} from "./canvas-projection.js";
import { CanvasGesture, useInteractionEmitter } from "./canvas-gesture.js";
import { CanvasSelection, deleteElements } from "./node-changes.js";
import { flowAriaLabels, flowBehaviour } from "./canvas-flow.js";
import { useCanvasLinks } from "./canvas-links.js";
import { LinkLabelContext } from "./link-label-editor.js";
import { useCanvasCards } from "./canvas-cards.js";
import { trackQuickAddSide } from "./quick-add-tracking.js";
import { CanvasViewportOverlays, ConnectCursor } from "./canvas-overlays.js";
import type { DiagramHistoryProps } from "./history.js";
import {
  DiagramProvider,
  DropPreviewContext,
  useEditorContext,
} from "./provider.js";
import { useModelingLocale } from "./i18n.js";
import { type ModelingLocaleOptions } from "./i18n.js";
import { CanvasNotice, noticeOf, useCanvasNotice } from "./canvas-notice.js";
import { registerExportRenderer } from "./export-rendering.js";
import { RelationMarkers, createRelationMarkers } from "./relation-markers.js";
import { ViewportController } from "./viewport.js";
import { KeepSelectionVisible } from "./keep-selection-visible.js";
import type { DiagramViewportRequest } from "./viewport.js";
import { RemotePresence } from "./remote-presence.js";
import type { RemoteDiagramInteraction } from "./collaboration.js";
import type { DiagramInteraction } from "@scalengi/modeling-core";
import type {
  DiagramAccess,
  DiagramPresence,
  LocalPresence,
} from "./collaboration.js";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useId,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  useReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ViewportPortal,
  useViewportStore,
  useReactFlowStoreApi,
} from "@xyflow/react";
import {
  addAdjacent,
  moveNodeLabel,
  renameNode,
  type DiagramDocument,
  type DiagramNode,
  type Point,
  type ShapeDefinition,
  type ShapeRegistry,
  type Side,
} from "@scalengi/modeling-core";
import { DiagramCard, QuickAddHoverContext } from "./node.js";
import { QuickAddHoverStore } from "./hover-zones.js";
import type { ElementDecorationSource } from "./host-extension.js";
import { useLinkCursor } from "./connection.js";
import { LinkContext, LinkDraftContext, LinkEdge } from "./links.js";
import { QuickDropPalette } from "./quick-drop.js";
import type { AlignmentGuide } from "./alignment.js";
const nodeTypes = { diagram: DiagramCard };
const edgeTypes = { link: LinkEdge };
export type DiagramEditorProps = ModelingLocaleOptions &
  DiagramHistoryProps & {
    document: DiagramDocument;
    selectedElementIds?: readonly string[];
    onSelectionChange?: (ids: readonly string[]) => void;
    controls?: boolean;
    minimap?: boolean;
    /** Business guidance only; structural validation and access remain mandatory. */
    bpmnGuidance?: boolean;
    background?: boolean;
    quickAdd?: boolean;
    viewportRequest?: DiagramViewportRequest;
    registry: ShapeRegistry;
    paletteLibraryIds?: readonly string[];
    onChange: (
      document: DiagramDocument,
      basis?: DiagramDocument,
    ) => boolean | void;
    access?: DiagramAccess;
    presence?: readonly DiagramPresence[];
    interactions?: readonly RemoteDiagramInteraction[];
    onInteractionChange?: (event: DiagramInteraction) => void;
    onPresenceChange?: (presence: LocalPresence) => void;
    onSelectNode?: (id: string | null) => void;
    onSelectEdge?: (id: string) => void;
    mode?: "select" | "pan" | "connect";
    renderShape?: (shape: ShapeDefinition, node: DiagramNode) => ReactNode;
    decorations?: ElementDecorationSource;
    /** Guides and light snapping to nearby edges and centres while shapes move. */
    alignmentGuides?: boolean;
    /**
     * Automatic layout engines supplied by the host, by library id, for example
     * `{ bpmn: bpmnAutoLayout }` with the `layout` module. The palette shows
     * « Mettre en forme » next to the library choice when the active library
     * has an engine that handles the document.
     */
    autoLayout?: Readonly<Record<string, DiagramAutoLayout>>;
  };
/** Main reading direction of a laid-out diagram. */
export type DiagramLayoutDirection = "horizontal" | "vertical";
/**
 * A layout engine: it returns the same elements, with the same ids, at new
 * positions. The editor applies the result as one change that can be undone.
 */
export type DiagramAutoLayout = {
  /** True when the engine knows how to lay out this document. */
  canLayout: (document: DiagramDocument, registry: ShapeRegistry) => boolean;
  layout: (
    document: DiagramDocument,
    registry: ShapeRegistry,
    options: { direction: DiagramLayoutDirection },
  ) => Promise<{ document: DiagramDocument }>;
};
import { paletteShapes } from "./palette.js";
export function DiagramEditor(props: DiagramEditorProps) {
  return (
    <DiagramProvider
      {...props}
      className="sd-direct-editor"
      onChange={(next, _transaction, context) =>
        props.onChange(next, context?.basis)
      }
    >
      <DirectCanvas original={props} />
    </DiagramProvider>
  );
}
function DirectCanvas({ original }: { original: DiagramEditorProps }) {
  const { change, controller } = useEditorContext();
  return (
    <>
      <CanvasNotice
        message={controller.notice}
        onClose={controller.dismissNotice}
      />
      <EditorCanvas
        {...original}
        onChange={change}
        selectedElementIds={controller.selectedElementIds}
        onSelectionChange={controller.select}
      />
    </>
  );
}

export function EditorCanvas({
  document,
  selectedElementIds,
  onSelectionChange,
  controls = true,
  minimap = true,
  background = true,
  quickAdd = true,
  viewportRequest,
  registry,
  paletteLibraryIds,
  onChange,
  onSelectNode,
  onSelectEdge,
  mode = "select",
  access,
  presence = [],
  interactions,
  onInteractionChange,
  onPresenceChange,
  renderShape,
  decorations,
  alignmentGuides = true,
}: DiagramEditorProps) {
  const { t, locale } = useModelingLocale();
  const dropPreview = useContext(DropPreviewContext);
  const ariaLabelConfig = useMemo(() => flowAriaLabels(t), [t]);
  const [notice, setNotice] = useCanvasNotice();
  const markerPrefix = useId().replaceAll(":", "");
  const flow = useReactFlow();
  const flowStore = useReactFlowStoreApi();
  const canvasRoot = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    if (canvasRoot.current)
      return registerExportRenderer(canvasRoot.current, setExporting);
  }, []);
  const nodesById = useMemo(
    () => new Map(document.nodes.map((node) => [node.id, node])),
    [document.nodes],
  );
  const attachedByHost = useMemo(
    () => attachedByHostOf(document.nodes),
    [document.nodes],
  );
  const { partitionIds, lastPartitionIds } = useMemo(
    () => partitionsOf(document, registry, nodesById),
    [document, registry, nodesById],
  );
  const relationMarkers = useMemo(
    () => createRelationMarkers(document, registry, markerPrefix, nodesById),
    [document, registry, markerPrefix, nodesById],
  );
  const canCull = useMemo(
    () => canCullLinks(document.edges, nodesById),
    [document.edges, nodesById],
  );
  // One explicit object per concern instead of refs that evolve together.
  const [gesture] = useState(() => new CanvasGesture());
  const emit = useInteractionEmitter(gesture, document, onInteractionChange);
  const [selection] = useState(() => new CanvasSelection());
  useEffect(() => {
    selection.onPresenceChange = onPresenceChange;
    selection.onSelectionChange = onSelectionChange;
  });
  const editable = useCallback(
    (id: string) =>
      !access?.readOnly &&
      !access?.lockedElementIds?.includes(id) &&
      !access?.locks?.some((lock) => lock.elementId === id),
    [access],
  );

  const cursor = useLinkCursor();
  const zoom = useViewportStore((s) => s.transform[2]);
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);
  const {
    linkDrafts,
    linkLabels,
    onEdgeDoubleClick,
    borderHover,
    linkTool,
    quickDrop,
    onQuickDrop,
    closeQuickDrop,
    startLinkFromGrip,
    resetLinkTool,
    linkContext,
    armed,
    connecting,
  } = useCanvasLinks({
    document,
    registry,
    mode,
    readOnly: !!access?.readOnly,
    editable,
    onChange,
    setNotice,
    canvasRoot,
    flowStore,
  });
  const quickHover = useMemo(() => new QuickAddHoverStore(), []);
  useEffect(() => () => quickHover.clear(), [quickHover]);
  const trackQuickAdd = (
    event: ReactPointerEvent<HTMLDivElement>,
    tap = false,
  ) =>
    trackQuickAddSide(event, tap, {
      enabled:
        quickAdd &&
        mode === "select" &&
        !access?.readOnly &&
        !linkTool.state &&
        !quickDrop,
      flow,
      document,
      registry,
      selected: selection.ids,
      editable,
      quickHover,
    });
  const onAddAdjacent = useCallback(
    (id: string, side: Side, shapeId: string) =>
      onChange(addAdjacent(document, registry, id, shapeId, side)),
    [document, registry, onChange],
  );
  const onRename = useCallback(
    (id: string, label: string, originalLabel: string) =>
      onChange(
        renameNode(document, id, label),
        renameNode(document, id, originalLabel),
      ),
    [document, onChange],
  );
  const onMoveLabel = useCallback(
    (id: string, offset: Point | null) => {
      try {
        onChange(moveNodeLabel(document, id, offset), document);
      } catch (error) {
        setNotice(noticeOf(error, "Modification refusée"));
      }
    },
    [document, onChange, setNotice],
  );
  const shapes = useMemo(
    () => paletteShapes(registry, paletteLibraryIds),
    [registry, paletteLibraryIds],
  );
  useEffect(() => {
    resetLinkTool();
    linkDrafts.set(null);
    // A new mode or document drops the link being drawn.
  }, [mode, document.id, resetLinkTool, linkDrafts]);
  const {
    rendered,
    edges,
    selectedEdge,
    onNodesChange,
    onEdgesChange,
    restoreNodes,
  } = useCanvasCards({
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
  });
  // The deletion is one change of the document; the canvas follows it.
  const onBeforeDelete = useCallback(
    async (deleted: { nodes: { id: string }[]; edges: { id: string }[] }) => {
      const next = deleteElements(
        document,
        editable,
        deleted.nodes.map((node) => node.id),
        deleted.edges.map((edge) => edge.id),
      );
      if (next !== document) onChange(next, document);
      return false;
    },
    [document, editable, onChange],
  );
  /** Escape or a cancelled pointer drops the gesture and the link being drawn. */
  function abortGesture() {
    emit("cancel", true);
    gesture.cancel();
    restoreNodes();
    linkTool.reset();
    linkDrafts.set(null);
    setGuides([]);
  }
  return (
    <div
      className="sd-editor"
      ref={canvasRoot}
      lang={locale}
      data-mode={mode}
      onPointerDownCapture={linkTool.handlers.onPointerDownCapture}
      onPointerUp={(event) => {
        linkTool.handlers.onPointerUp(event);
        if (event.pointerType !== "mouse") trackQuickAdd(event, true);
      }}
      onPointerMove={(event) => {
        cursor.move(event);
        linkTool.handlers.onPointerMove(event);
        trackQuickAdd(event);
        selection.pointer(() =>
          flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
        );
      }}
      onPointerLeave={() => {
        cursor.leave();
        borderHover.set(null);
        quickHover.set(null);
        selection.leave();
      }}
      onPointerCancel={abortGesture}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          abortGesture();
          onSelectNode?.(null);
          onSelectionChange?.([]);
        }
      }}
    >
      <CanvasNotice message={notice} onClose={() => setNotice("")} />
      <QuickAddHoverContext.Provider value={quickHover}>
        <LinkContext.Provider value={linkContext}>
          <LinkDraftContext.Provider value={linkDrafts}>
            <LinkLabelContext.Provider value={linkLabels}>
              <ReactFlow
                proOptions={{ hideAttribution: true }}
                ariaLabelConfig={ariaLabelConfig}
                nodes={rendered}
                edges={edges}
                onlyRenderVisibleElements={
                  !exporting && canCull && document.nodes.length > 250
                }
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onBeforeDelete={onBeforeDelete}
                onNodeClick={(_, node) => {
                  if (mode !== "connect") onSelectNode?.(node.id);
                }}
                onEdgeClick={(_, edge) => onSelectEdge?.(edge.id)}
                onEdgeDoubleClick={onEdgeDoubleClick}
                onPaneClick={() => {
                  onSelectNode?.(null);
                  onSelectionChange?.([]);
                  linkTool.reset();
                }}
                {...flowBehaviour(mode, !!access?.readOnly)}
              >
                <ViewportPortal>
                  <RelationMarkers definitions={relationMarkers.definitions} />
                </ViewportPortal>
                <ViewportPortal>
                  <CanvasViewportOverlays
                    mode={mode}
                    selectedEdge={selectedEdge || null}
                    linkState={linkTool.state}
                    quickDrop={quickDrop}
                    borderHover={borderHover}
                    guides={guides}
                    zoom={zoom}
                  />
                </ViewportPortal>
                <ViewportController request={viewportRequest} />
                <KeepSelectionVisible
                  nodeId={
                    selectedElementIds?.length === 1 &&
                    nodesById.has(selectedElementIds[0]!)
                      ? selectedElementIds[0]!
                      : null
                  }
                />
                <RemotePresence
                  peers={presence}
                  document={document}
                  interactions={interactions}
                  access={access}
                />
                {background && <Background gap={22} color="#d6d9df" />}
                {controls && <Controls />}
                {minimap && (
                  <MiniMap
                    pannable
                    zoomable
                    nodeColor={minimapNodeColor}
                    nodeStrokeColor={minimapNodeStrokeColor}
                    nodeStrokeWidth={MINIMAP_STROKE_WIDTH}
                  />
                )}
              </ReactFlow>
            </LinkLabelContext.Provider>
          </LinkDraftContext.Provider>
        </LinkContext.Provider>
      </QuickAddHoverContext.Provider>
      {quickDrop && (
        <QuickDropPalette
          drop={quickDrop}
          family={
            nodesById.get(quickDrop.sourceId)?.shapeId.split(":")[0] ?? ""
          }
          shapes={shapes}
          onPick={onQuickDrop}
          onClose={closeQuickDrop}
        />
      )}
      {mode === "connect" && (
        <ConnectCursor
          cursorRef={cursor.ref}
          active={connecting || armed}
          armed={armed}
        />
      )}
    </div>
  );
}
