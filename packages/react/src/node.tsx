import { QuickShapePicker } from "./quick-drop.js";
import { useModelingLocale } from "./i18n.js";
import { neutralCss, neutralRoles } from "./neutral-theme.js";
import {
  resolveShapeAppearance,
  scalengiDesignTokens,
} from "@scalengi/modeling-core";
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type ReactNode,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Handle,
  NodeResizeControl,
  Position,
  useReactFlow,
  type Node as FlowNode,
  type NodeProps,
} from "@xyflow/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  MoveDiagonal,
  Plus,
} from "lucide-react";
import type {
  DiagramNode,
  Point,
  ShapeDefinition,
  Side,
} from "@scalengi/modeling-core";
import {
  NotationCaptions,
  NotationSymbol,
  symbolPlacement,
} from "./notation.js";
import { ShapeConceptIcon } from "./visual-icon.js";
import { ElementDecorations } from "./element-decorations.js";
import type { ElementDecorationSource } from "./host-extension.js";
import { ShapeMarker, ShapeVisual, ShapeParameterMarkers } from "./shape.js";
import { CompartmentView } from "./compartments.js";
import { captionBelow, type QuickAddHoverStore } from "./hover-zones.js";
import { useClampedLabel } from "./clamp-label.js";

/** Which quick-add arrow the pointer approaches, set by the editor from pointer moves. */
export const QuickAddHoverContext = createContext<QuickAddHoverStore | null>(
  null,
);
const noHover = () => () => {};
function useQuickAddSide(id: string): Side | null {
  const store = useContext(QuickAddHoverContext);
  const get = useCallback(() => store?.sideFor(id) ?? null, [store, id]);
  return useSyncExternalStore(store?.subscribe ?? noHover, get, get);
}
export type CardData = Record<string, unknown> & {
  node: DiagramNode;
  editable: boolean;
  quickAdd?: boolean;
  shape: ShapeDefinition;
  shapes: readonly ShapeDefinition[];
  onAddAdjacent: (id: string, side: Side, shapeId: string) => void;
  /** Press on a quick-add arrow and slide: draws a link from this shape. */
  onStartLink?: (id: string, event: ReactPointerEvent<Element>) => void;
  onRename: (id: string, label: string, originalLabel: string) => void;
  /** Moves the text drawn outside the shape; `null` puts it back. */
  onMoveLabel?: (id: string, offset: Point | null) => void;
  customContent?: ReactNode;
  documentId: string;
  decorations?: ElementDecorationSource;
  partition?: boolean;
  /** Last lane of its pool: the only one that draws the bottom edge. */
  partitionLast?: boolean;
  /** Pool covered by its lanes: only the title band shows its own corners. */
  partitioned?: boolean;
  /** Vertical container: title band on top, lanes side by side. */
  vertical?: boolean;
  /** Title band size, on the side the layout puts it. */
  headerSize?: number;
  onAddPartition: (id: string) => void;
  onPreviewPartition: (id: string, height: number) => void;
  onResizePartition: (id: string, height: number) => void;
  onCancelPartition: () => void;
};
export type CardNode = FlowNode<CardData, "diagram">;
/**
 * Stacked lanes share their dividers: each lane draws its top edge only, the
 * last one also closes the pool. The left edge is the pool header line. Side
 * by side lanes (vertical pool) do the same across: left edge, last closes.
 */
function borderWidths(
  width: number,
  lane?: boolean,
  last?: boolean,
  vertical?: boolean,
) {
  if (!lane) return width;
  return vertical
    ? `0 ${last ? width : 0}px ${width}px ${width}px`
    : `${width}px ${width}px ${last ? width : 0}px 0`;
}
const sides = [
  { side: "top", position: Position.Top, Icon: ArrowUp },
  { side: "right", position: Position.Right, Icon: ArrowRight },
  { side: "bottom", position: Position.Bottom, Icon: ArrowDown },
  { side: "left", position: Position.Left, Icon: ArrowLeft },
] as const;
export const DiagramCard = memo(function DiagramCard({
  id,
  data,
  selected,
  dragging,
}: NodeProps<CardNode>) {
  const { t } = useModelingLocale();
  const { getZoom } = useReactFlow();
  const [side, setSide] = useState<Side | null>(null);
  const approached = useQuickAddSide(id);
  // Opened with Enter or Space on an arrow: the focus enters the choices.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const gripPress = useRef<{ x: number; y: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const originalLabel = useRef(data.node.label);
  const lanePreview = useRef(data.onPreviewPartition);
  const laneCommit = useRef(data.onResizePartition);
  const [draft, setDraft] = useState(data.node.label);
  // Text drawn outside the symbol (event, gateway, data item) moves on its
  // own: pressed and slid, it leaves the shape where it is.
  const captionOutside =
    data.shape.markerPosition === "center" && !data.shape.container;
  const captionMovable =
    captionOutside && data.editable && !!data.onMoveLabel && !editing;
  const captionPress = useRef<{
    pointerId: number;
    x: number;
    y: number;
    origin: Point;
  } | null>(null);
  const [captionDrag, setCaptionDrag] = useState<Point | null>(null);
  const captionOffset = captionOutside
    ? (captionDrag ?? data.node.labelOffset)
    : undefined;
  const quickAddAvailable =
    selected &&
    !dragging &&
    !editing &&
    data.editable &&
    data.quickAdd !== false &&
    !data.shape.container;
  useEffect(() => {
    if (quickAddAvailable) return;
    gripPress.current = null;
    setSide(null);
  }, [quickAddAvailable]);
  const family = data.shape.id.split(":")[0] ?? "";
  const visual = data.shape.visual;
  const note = visual?.frame === "annotation";
  const compartments = data.shape.compartments?.(data.node);
  const LabelEditor = visual?.layout === "column" ? "textarea" : "input";
  const external =
    !!visual?.externalProperty &&
    data.node.properties[visual.externalProperty] === true;
  const dashed =
    !!data.shape.dashedWhen &&
    data.node.properties[data.shape.dashedWhen.key] ===
      data.shape.dashedWhen.value;
  const presentation = {
    ...(external ? { fill: "#f5f5f5", stroke: "#000000", dashed: true } : {}),
    ...(dashed ? { dashed: true } : {}),
    ...data.node.style,
  };
  const style = resolveShapeAppearance(data.shape, presentation);
  const labelText = useRef<HTMLSpanElement>(null);
  useClampedLabel(labelText, {
    text: data.node.label,
    width: data.node.size.width,
    height: data.node.size.height,
    fontSize: style.fontSize ?? 12.5,
    enabled: !editing && !data.shape.container,
  });
  const neutral = neutralRoles(data.shape, data.node.style);
  const fill = neutral.fill ? neutralCss.fill : style.fill;
  const stroke = neutral.stroke
    ? neutralCss.stroke
    : (style.stroke ?? data.shape.color);
  // A lane is resized across its pool: height, or width side by side.
  const extent = data.vertical ? data.node.size.width : data.node.size.height;
  const pointer = (e: { clientX: number; clientY: number }) =>
    data.vertical ? e.clientX : e.clientY;
  function commit() {
    data.onRename(id, draft, originalLabel.current);
    setEditing(false);
  }
  // A double-click anywhere on a shape edits its text, wherever the text is
  // drawn (under an event, beside a data store). A container is renamed from
  // its title only: its body holds other shapes.
  function startEditing(event: ReactMouseEvent) {
    const target = event.target as Element;
    if (
      editing ||
      target.closest("button, input, textarea, select, a") ||
      (data.shape.container && !target.closest(".sd-card-content"))
    )
      return;
    event.stopPropagation();
    if (!data.editable) return;
    originalLabel.current = data.node.label;
    setDraft(data.node.label);
    setEditing(true);
  }
  return (
    <div
      onDoubleClick={startEditing}
      data-editable={data.editable}
      data-frame={visual?.frame}
      data-layout={visual?.layout}
      data-notation={!!visual && !visual.icon ? "native" : undefined}
      data-external={external || undefined}
      className={`sd-card sd-${data.shape.kind}${data.shape.container ? " sd-container" : ""}${data.vertical ? " sd-vertical" : ""}${data.shape.container?.partitionShapeId ? " sd-pool" : ""}${data.partitioned ? " sd-partitioned" : ""}${data.partition ? " sd-lane" : ""}${data.node.properties["bpmn:isExpanded"] === true || (data.shape.container && data.shape.semanticType === "bpmn:SubProcess") ? " sd-expanded" : ""}${selected ? " is-selected" : ""}${dragging ? " is-dragging" : ""}${data.shape.visual && !data.node.label ? " is-unlabelled" : ""}${data.shape.markerPosition === "center" ? " sd-central-symbol" : ""}`}
      style={
        {
          "--shape-color": stroke,
          "--shape-fill": fill,
          "--notation-header": `${Math.min(42, data.node.size.height * 0.3)}px`,
          "--notation-cap": `${Math.min(18, data.node.size.height / 7) * 2 + 8}px`,
          "--container-header": `${data.headerSize ?? data.shape.container?.headerSize ?? 0}px`,
          "--caption-below": `${captionBelow(data.node, data.shape)}px`,
        } as CSSProperties
      }
    >
      <div className="sd-shape-layer" style={{ opacity: style.opacity ?? 1 }}>
        {data.shape.container && !visual ? (
          <div
            className="sd-container-outline"
            style={{
              background: fill ?? "#ffffff",
              borderColor: stroke,
              borderWidth: borderWidths(
                style.strokeWidth ?? (data.partition ? 1 : 2),
                data.partition,
                data.partitionLast,
                data.vertical,
              ),
              borderStyle: style.dashed ? "dashed" : "solid",
            }}
          />
        ) : (
          <ShapeVisual
            shape={data.shape}
            style={presentation}
            size={data.node.size}
            selected={selected}
            neutral={neutral}
          />
        )}
      </div>
      {!data.partition &&
        sides.map(({ side, position }) => (
          <Handle
            key={side}
            id={side}
            type="source"
            position={position}
            isConnectable={false}
            className="sd-handle"
          />
        ))}
      {visual?.icon && (
        <span className="sd-concept-icon" style={{ color: stroke }}>
          <ShapeConceptIcon shape={data.shape} />
        </span>
      )}
      {visual?.symbol && (
        <span
          className="sd-notation-symbol"
          style={{
            color: stroke,
            ...symbolPlacement(
              visual.frame,
              data.node.size.width,
              data.node.size.height,
            ),
          }}
        >
          <NotationSymbol symbol={visual.symbol} />
        </span>
      )}
      {visual?.heading && visual.layout === "column" && (
        <div className="sd-notation-heading" style={{ color: stroke }}>
          {t(visual.heading)}
        </div>
      )}
      <span className={`sd-marker sd-marker-${data.shape.marker ?? "none"}`}>
        <ShapeMarker shape={data.shape} />
      </span>
      <div
        // A lane is not draggable, so the canvas would take its double-click
        // as a zoom: its title keeps the double-click for renaming.
        className={`sd-card-content${data.partition && data.editable ? " nopan" : ""}${compartments ? " sd-compartmented" : ""}${captionMovable ? " sd-caption-movable nodrag" : ""}`}
        onPointerDown={(event) => {
          if (!captionMovable || event.button !== 0) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          captionPress.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            origin: data.node.labelOffset ?? { x: 0, y: 0 },
          };
        }}
        onPointerMove={(event) => {
          const press = captionPress.current;
          if (!press || press.pointerId !== event.pointerId) return;
          const zoom = getZoom();
          const dx = (event.clientX - press.x) / zoom,
            dy = (event.clientY - press.y) / zoom;
          if (!captionDrag && Math.hypot(dx, dy) * zoom < 3) return;
          setCaptionDrag({ x: press.origin.x + dx, y: press.origin.y + dy });
        }}
        onPointerUp={(event) => {
          const press = captionPress.current;
          if (!press || press.pointerId !== event.pointerId) return;
          captionPress.current = null;
          if (captionDrag) data.onMoveLabel?.(id, captionDrag);
          setCaptionDrag(null);
        }}
        onPointerCancel={() => {
          captionPress.current = null;
          setCaptionDrag(null);
        }}
        style={{
          translate: captionOffset
            ? `${captionOffset.x}px ${captionOffset.y}px`
            : undefined,
          color:
            !data.node.style?.textColor &&
            (data.shape.markerPosition === "center" ||
              style.fill === "transparent")
              ? "var(--modeling-caption-ink, hsl(var(--foreground, 215 28% 24%)))"
              : neutral.text
                ? neutralCss.text
                : style.textColor,
          fontSize: style.fontSize,
          // A note reads as running text: regular weight, from the left.
          fontWeight: style.bold
            ? 700
            : note
              ? 400
              : scalengiDesignTokens.fontWeight,
          fontStyle: style.italic ? "italic" : undefined,
          textAlign: style.textAlign ?? (note ? "left" : "center"),
          opacity: style.opacity ?? 1,
        }}
        title={
          data.editable ? t("Double-cliquer pour modifier le texte") : undefined
        }
      >
        {data.customContent ??
          (compartments && !editing ? (
            <CompartmentView
              layout={compartments}
              label={data.node.label}
              stroke={stroke}
            />
          ) : editing ? (
            <LabelEditor
              className="nodrag nopan"
              autoFocus
              aria-label={t("Libellé du diagramme")}
              maxLength={300}
              value={draft}
              onChange={(
                e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
              ) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (
                  e.key === "Enter" &&
                  (LabelEditor === "input" || e.ctrlKey || e.metaKey)
                ) {
                  e.preventDefault();
                  commit();
                }
                if (e.key === "Escape") {
                  setEditing(false);
                }
              }}
            />
          ) : (
            <>
              <span ref={labelText}>{data.node.label}</span>
              {visual?.layout === "architecture" ||
              visual?.layout === "actor" ? (
                <>
                  <small className="sd-notation-type">
                    [{t(visual.heading ?? data.shape.title)}
                    {external ? t(" · externe") : ""}]
                  </small>
                  {visual.detailFields?.map((key) =>
                    typeof data.node.properties[key] === "string" &&
                    data.node.properties[key] ? (
                      <span className="sd-notation-detail" key={key}>
                        {String(data.node.properties[key])}
                      </span>
                    ) : null,
                  )}
                </>
              ) : null}
            </>
          ))}
      </div>
      <ShapeParameterMarkers shape={data.shape} node={data.node} />
      <NotationCaptions captions={visual?.captions} node={data.node} />
      {data.decorations && (
        <ElementDecorations
          source={data.decorations}
          documentId={data.documentId}
          elementId={id}
        />
      )}
      {quickAddAvailable &&
        sides.map(({ side: direction, Icon }) => (
          <div
            key={direction}
            className={`sd-quick-zone sd-quick-${direction} nodrag nopan${(side ?? approached) === direction ? " is-shown" : ""}`}
          >
            <button
              type="button"
              aria-label={t("Ajout rapide {0}", {
                "0": t(
                  {
                    top: "Haut",
                    bottom: "Bas",
                    left: "Gauche",
                    right: "Droite",
                  }[direction],
                ),
              })}
              title={t("Ajouter un élément")}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!data.editable || e.button !== 0) return;
                gripPress.current = { x: e.clientX, y: e.clientY };
                data.onStartLink?.(id, e);
              }}
              onPointerMove={(e) => {
                const press = gripPress.current;
                if (
                  press &&
                  Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4
                ) {
                  setSide(null);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                const press = gripPress.current;
                gripPress.current = null;
                // The arrow was dragged to draw a link, not clicked.
                if (
                  press &&
                  Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4
                )
                  return;
                setKeyboardOpen(e.detail === 0);
                setSide(direction);
              }}
            >
              <Icon size={14} />
            </button>
          </div>
        ))}
      {quickAddAvailable && side && (
        <QuickShapePicker
          key={side}
          family={family}
          shapes={data.shapes}
          className={`sd-palette-${side}`}
          label={t("Ajouter un élément")}
          focusFirst={keyboardOpen}
          isolate
          onPick={(shapeId) => {
            data.onAddAdjacent(id, side, shapeId);
            setSide(null);
          }}
          onClose={(reason) => {
            const opener = side;
            setSide(null);
            if (reason === "escape")
              window.document
                .querySelector<HTMLElement>(
                  `.react-flow__node[data-id="${CSS.escape(id)}"] .sd-quick-${opener} button`,
                )
                ?.focus();
          }}
        />
      )}
      {selected && data.editable && data.shape.container?.partitionShapeId && (
        <button
          type="button"
          className="sd-pool-add nodrag nopan"
          aria-label={t("Ajouter une lane")}
          title={t("Ajouter une lane")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            data.onAddPartition(id);
          }}
        >
          <Plus size={16} />
        </button>
      )}
      {data.partition && data.editable && (
        <div
          className="sd-lane-separator nodrag nopan"
          role="separator"
          aria-label={
            data.vertical ? t("Largeur de la lane") : t("Hauteur de la lane")
          }
          aria-orientation={data.vertical ? "vertical" : "horizontal"}
          tabIndex={0}
          aria-valuenow={extent}
          aria-valuemin={50}
          aria-valuemax={8192}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            const keys = data.vertical
              ? ["ArrowLeft", "ArrowRight"]
              : ["ArrowUp", "ArrowDown"];
            if (keys.includes(e.key)) {
              e.preventDefault();
              e.stopPropagation();
              data.onResizePartition(
                id,
                extent + (e.key === keys[1] ? 10 : -10),
              );
            }
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            laneCommit.current = data.onResizePartition;
            lanePreview.current = data.onPreviewPartition;
            e.currentTarget.dataset.start = String(pointer(e));
            e.currentTarget.dataset.extent = String(extent);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const delta =
                (pointer(e) - Number(e.currentTarget.dataset.start)) /
                getZoom();
              lanePreview.current(
                id,
                Number(e.currentTarget.dataset.extent) + delta,
              );
            }
          }}
          onPointerCancel={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.releasePointerCapture(e.pointerId);
            data.onCancelPartition();
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
              laneCommit.current(
                id,
                Number(e.currentTarget.dataset.extent) +
                  (pointer(e) - Number(e.currentTarget.dataset.start)) /
                    getZoom(),
              );
            }
          }}
        />
      )}
      {selected && !dragging && data.editable && !data.partition && (
        <NodeResizeControl
          position="bottom-right"
          minWidth={data.shape.container ? 240 : 40}
          minHeight={
            data.shape.container
              ? 120
              : Math.min(40, data.shape.defaultSize.height)
          }
          keepAspectRatio={
            data.shape.kind === "ellipse" || data.shape.kind === "diamond"
          }
          className="sd-resize-control"
        >
          <MoveDiagonal size={14} />
        </NodeResizeControl>
      )}
    </div>
  );
});
