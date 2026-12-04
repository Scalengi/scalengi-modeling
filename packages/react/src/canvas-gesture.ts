import { useEffect, useRef } from "react";
import type {
  DiagramDocument,
  DiagramInteraction,
  Point,
  Size,
} from "@scalengi/modeling-core";
import { useStableCallbacks } from "./stable-callbacks.js";

export type GeometryDraft = { position?: Point; size?: Size };

/**
 * One move or resize in progress on the canvas: the document it started from,
 * the shapes still held, and their previewed geometry. The document changes
 * once, when the gesture ends; peers see the preview through interactions.
 */
export class CanvasGesture {
  /** Document the gesture started from; null between gestures. */
  base: DiagramDocument | null = null;
  /** Interaction id shared with peers; empty once announced as finished. */
  id = "";
  sequence = 0;
  /** Time of the last announced update, to throttle them. */
  last = 0;
  kind: "move" | "resize" = "move";
  /** A lane divider drag owns its preview: measured sizes are only echoes. */
  divider = false;
  /** Shapes still held by the pointer or the keyboard. */
  readonly active = new Set<string>();
  readonly drafts = new Map<string, GeometryDraft>();

  begin(document: DiagramDocument, kind?: "move" | "resize") {
    this.base ??= document;
    this.id ||= crypto.randomUUID();
    if (kind) this.kind = kind;
  }
  draft(id: string, patch: GeometryDraft) {
    this.drafts.set(id, { ...this.drafts.get(id), ...patch });
  }
  /** Ends the gesture after a commit or a refusal. */
  finish() {
    this.base = null;
    this.drafts.clear();
    this.divider = false;
    this.kind = "move";
  }
  /** Drops the gesture, held shapes included. */
  cancel() {
    this.active.clear();
    this.finish();
  }
  /** Previewed geometry of every drafted shape, from `basis`. */
  geometry(basis: DiagramDocument) {
    return [...this.drafts].flatMap(([id, draft]) => {
      const node = basis.nodes.find((n) => n.id === id);
      return node
        ? [
            {
              id,
              position: draft.position ?? node.position,
              size: draft.size ?? node.size,
            },
          ]
        : [];
    });
  }
}

export type EmitInteraction = (
  phase: DiagramInteraction["phase"],
  force?: boolean,
) => void;

/**
 * Announces the gesture to peers: updates at most every 33 ms, a heartbeat
 * every 500 ms while shapes are held, and a cancel when the document changes
 * or the canvas unmounts. Stable for the life of the canvas.
 */
export function useInteractionEmitter(
  gesture: CanvasGesture,
  document: DiagramDocument,
  onInteractionChange: ((event: DiagramInteraction) => void) | undefined,
): EmitInteraction {
  const latestDocument = useRef(document);
  useEffect(() => {
    latestDocument.current = document;
  });
  const { emit } = useStableCallbacks({
    emit: (phase: DiagramInteraction["phase"], force = false) => {
      if (!onInteractionChange || !gesture.id) return;
      const now = performance.now();
      if (!force && now - gesture.last < 33) return;
      gesture.last = now;
      const basis = gesture.base ?? latestDocument.current;
      onInteractionChange({
        protocolVersion: 1,
        documentId: basis.id,
        gestureId: gesture.id,
        sequence: ++gesture.sequence,
        phase,
        kind: gesture.kind,
        nodes: gesture.geometry(basis),
      });
      if (phase !== "update") gesture.id = "";
    },
  });
  useEffect(() => {
    const timer = setInterval(() => {
      if (gesture.active.size) emit("update", true);
    }, 500);
    return () => {
      clearInterval(timer);
      emit("cancel", true);
    };
  }, [document.id, gesture, emit]);
  return emit;
}
