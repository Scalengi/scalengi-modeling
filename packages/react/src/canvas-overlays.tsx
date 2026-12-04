import type { RefObject } from "react";
import { useReactFlow } from "@xyflow/react";
import { AlignmentGuides, type AlignmentGuide } from "./alignment.js";
import { useModelingLocale } from "./i18n.js";
import { LinkToolPreview, type LinkToolState } from "./link-tool.js";
import {
  BorderHoverPreview,
  LinkEditor,
  shapeFromInternal,
  type BorderHoverStore,
} from "./links.js";
import type { QuickDrop } from "./quick-drop.js";

/** Drawn in diagram coordinates above the shapes: link handles, previews, guides. */
export function CanvasViewportOverlays({
  mode,
  selectedEdge,
  linkState,
  quickDrop,
  borderHover,
  guides,
  zoom,
}: {
  mode: "select" | "pan" | "connect";
  selectedEdge: string | null;
  linkState: LinkToolState | null;
  quickDrop: QuickDrop | null;
  borderHover: BorderHoverStore;
  guides: readonly AlignmentGuide[];
  zoom: number;
}) {
  const flow = useReactFlow();
  return (
    <>
      {mode === "select" && selectedEdge && (
        <LinkEditor edgeId={selectedEdge} />
      )}
      {linkState && <LinkToolPreview state={linkState} zoom={zoom} />}
      {mode === "select" && (
        <BorderHoverPreview store={borderHover} zoom={zoom} />
      )}
      {!linkState &&
        quickDrop &&
        (() => {
          const shape = shapeFromInternal(
            flow.getInternalNode(quickDrop.sourceId),
          );
          return shape ? (
            <LinkToolPreview
              state={{
                source: {
                  id: quickDrop.sourceId,
                  shape,
                  anchor: null,
                },
                pointer: quickDrop.point,
                target: null,
                armed: false,
              }}
              zoom={zoom}
            />
          ) : null;
        })()}
      <AlignmentGuides guides={guides} zoom={zoom} />
    </>
  );
}

/** Pointer and hint of the connect tool. */
export function ConnectCursor({
  cursorRef,
  active,
  armed,
}: {
  cursorRef: RefObject<SVGSVGElement | null>;
  active: boolean;
  armed: boolean;
}) {
  const { t } = useModelingLocale();
  return (
    <>
      <svg
        ref={cursorRef}
        className={`sd-link-cursor${active ? " is-active" : ""}`}
        width="24"
        height="24"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          className="sd-cursor-arrow"
          d="M3 3 L20 10 L12 12 L10 20 Z"
          fill="currentColor"
          stroke="white"
          strokeWidth="1.5"
        />
      </svg>
      <div className="sd-link-hint" role="status">
        {armed
          ? t("Choisir la destination · Échap pour annuler")
          : t(
              "Glisser d’un élément à un autre · près du bord pour un point précis",
            )}
      </div>
    </>
  );
}
