import {
  addPartition,
  resizePartition,
  type DiagramDocument,
  type ShapeRegistry,
} from "@scalengi/modeling-core";
import type { CanvasGesture, EmitInteraction } from "./canvas-gesture.js";
import type { PartitionHandlers } from "./canvas-projection.js";
import { noticeOf, type CanvasNoticeMessage } from "./canvas-notice.js";
import { useStableCallbacks } from "./stable-callbacks.js";

/**
 * Lane commands of the cards: add a lane, preview a divider drag live (lanes
 * below and their contents follow), commit it once, or cancel it. The
 * handlers keep one identity, so the projection does not change with them.
 */
export function usePartitionGestures({
  document,
  registry,
  gesture,
  emit,
  onChange,
  showGeometry,
  restore,
  setNotice,
}: {
  document: DiagramDocument;
  registry: ShapeRegistry;
  gesture: CanvasGesture;
  emit: EmitInteraction;
  onChange: (
    document: DiagramDocument,
    basis?: DiagramDocument,
  ) => boolean | void;
  /** Shows the drafted geometry of `preview` without changing the document. */
  showGeometry: (preview: DiagramDocument) => void;
  /** Puts the cards back on the document geometry. */
  restore: () => void;
  setNotice: (message: CanvasNoticeMessage) => void;
}): PartitionHandlers {
  return useStableCallbacks({
    onAddPartition: (id: string) => {
      onChange(addPartition(document, registry, id));
    },
    onPreviewPartition: (id: string, height: number) => {
      try {
        const preview = resizePartition(document, registry, id, height);
        gesture.begin(document, "resize");
        gesture.active.add(id);
        gesture.drafts.clear();
        for (const node of preview.nodes) {
          const original = document.nodes.find((n) => n.id === node.id)!;
          if (
            original.position.x !== node.position.x ||
            original.position.y !== node.position.y ||
            original.size.width !== node.size.width ||
            original.size.height !== node.size.height
          )
            gesture.drafts.set(node.id, {
              position: node.position,
              size: node.size,
            });
        }
        gesture.divider = true;
        showGeometry(preview);
        emit("update");
      } catch {
        /* Geometry constraints keep the last valid preview. */
      }
    },
    onCancelPartition: () => {
      emit("cancel", true);
      gesture.cancel();
      restore();
    },
    onResizePartition: (id: string, height: number) => {
      try {
        const edited = resizePartition(document, registry, id, height);
        for (const [nodeId] of gesture.drafts) {
          const node = edited.nodes.find((n) => n.id === nodeId);
          if (node)
            gesture.drafts.set(nodeId, {
              position: node.position,
              size: node.size,
            });
        }
        const accepted = onChange(edited, document) !== false;
        if (!accepted) restore();
        emit(accepted ? "commit" : "cancel", true);
      } catch (error) {
        restore();
        emit("cancel", true);
        setNotice(noticeOf(error, "Geste annulé"));
      } finally {
        gesture.cancel();
      }
    },
  });
}
