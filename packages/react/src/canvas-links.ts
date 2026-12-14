import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { Edge, ReactFlowStoreApi } from "@xyflow/react";
import {
  addConnectedAt,
  renameEdge,
  type DiagramDocument,
  type ShapeRegistry,
} from "@scalengi/modeling-core";
import { noticeOf, type CanvasNoticeMessage } from "./canvas-notice.js";
import { useLinkTool } from "./link-tool.js";
import {
  BorderHoverStore,
  LinkDraftStore,
  type LinkContextValue,
} from "./links.js";
import type { QuickDrop } from "./quick-drop.js";
import { LinkLabelStore } from "./link-label-editor.js";
import { useStableCallbacks } from "./stable-callbacks.js";

/**
 * Everything that draws links on the canvas: the connect tool, a press near
 * an outline, the quick-add grips, the bend handles of the selected link, and
 * the shape palette shown where a link is released on empty canvas.
 */
export function useCanvasLinks({
  document,
  registry,
  mode,
  readOnly,
  editable,
  onChange,
  setNotice,
  canvasRoot,
  flowStore,
}: {
  document: DiagramDocument;
  registry: ShapeRegistry;
  mode: "select" | "pan" | "connect";
  readOnly: boolean;
  editable: (id: string) => boolean;
  onChange: (
    document: DiagramDocument,
    basis?: DiagramDocument,
  ) => boolean | void;
  setNotice: (message: CanvasNoticeMessage) => void;
  canvasRoot: RefObject<HTMLDivElement | null>;
  flowStore: ReactFlowStoreApi;
}) {
  const linkDrafts = useMemo(() => new LinkDraftStore(), []);
  const [quickDrop, setQuickDrop] = useState<QuickDrop | null>(null);
  const borderHover = useMemo(() => new BorderHoverStore(), []);
  useEffect(() => {
    const unsubscribe = borderHover.subscribe(() => {
      if (canvasRoot.current)
        canvasRoot.current.dataset.border = borderHover.get()
          ? "true"
          : "false";
    });
    return () => {
      unsubscribe();
    };
  }, [borderHover, canvasRoot]);
  const linkTool = useLinkTool({
    borderEnabled: mode === "select" && !readOnly,
    borderHover,
    onBorderClick: (id) => {
      const state = flowStore.optionsStore.getState();
      state.resetSelectedElements();
      state.addSelectedNodes([id]);
    },
    document,
    registry,
    enabled: mode === "connect" && !readOnly,
    canEdit: editable,
    onChange,
    onNotice: setNotice,
    onDropEmpty: (sourceId, point, client) => {
      const box = canvasRoot.current?.getBoundingClientRect();
      if (!box) return;
      setQuickDrop({
        sourceId,
        point,
        at: { x: client.x - box.left, y: client.y - box.top },
      });
    },
  });
  const onQuickDrop = useCallback(
    (shapeId: string) => {
      if (!quickDrop) return;
      setQuickDrop(null);
      try {
        onChange(
          addConnectedAt(
            document,
            registry,
            quickDrop.sourceId,
            shapeId,
            quickDrop.point,
          ),
          document,
        );
      } catch (error) {
        setNotice(noticeOf(error, "Ajout refusé"));
      }
    },
    [quickDrop, document, registry, onChange, setNotice],
  );
  const closeQuickDrop = useCallback(() => setQuickDrop(null), []);
  const onGripDown = useRef(linkTool.begin);
  onGripDown.current = linkTool.begin;
  const startLinkFromGrip = useCallback(
    (id: string, event: ReactPointerEvent<Element>) =>
      onGripDown.current(id, event),
    [],
  );
  const { resetLinkTool } = useStableCallbacks({
    resetLinkTool: () => linkTool.reset(),
  });
  const armed = linkTool.state?.armed ?? false;
  const connecting = !!linkTool.state && !armed;
  const linkContext = useMemo<LinkContextValue>(
    () => ({
      document,
      registry,
      store: linkDrafts,
      canEdit: (edge) =>
        editable(edge.id) &&
        editable(edge.sourceNodeId) &&
        editable(edge.targetNodeId),
      onChange,
      onNotice: setNotice,
    }),
    [document, registry, linkDrafts, onChange, editable, setNotice],
  );
  // A double-click on a link types its text where it is drawn.
  const linkLabels = useMemo(() => new LinkLabelStore(), []);
  useEffect(() => {
    linkLabels.commit = (edgeId, label) => {
      try {
        onChange(renameEdge(document, edgeId, label), document);
      } catch (error) {
        setNotice(noticeOf(error, "Modification refusée"));
      }
    };
  }, [linkLabels, document, onChange, setNotice]);
  useEffect(() => () => linkLabels.set(null), [linkLabels, document.id, mode]);
  const onEdgeDoubleClick = useCallback(
    (event: { stopPropagation(): void }, flowEdge: Edge) => {
      const edge = document.edges.find((e) => e.id === flowEdge.id);
      if (mode !== "select" || readOnly || !edge || !linkContext.canEdit(edge))
        return;
      event.stopPropagation();
      linkLabels.set(edge.id);
    },
    [document, mode, readOnly, linkContext, linkLabels],
  );
  return {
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
  };
}
