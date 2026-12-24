import { useLocalHistory, nativeTextTarget } from "./history.js";
import { useModelingLocale } from "./i18n.js";
import { ModelingLocaleProvider } from "./i18n.js";
import { reducedMotion } from "./motion.js";
import {
  useCanvasNotice,
  noticeOf,
  type CanvasNoticeMessage,
} from "./canvas-notice.js";
import { useStableCallbacks } from "./stable-callbacks.js";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  ReactFlowProvider,
  useReactFlow,
  useReactFlowStoreApi,
} from "@xyflow/react";
import {
  addNode,
  addAdjacent,
  connectElements,
  updateEdgeRoute,
  renameNode,
  removeNode,
  removeEdge,
  setElementStyle,
  createTransaction,
  applyTransaction,
  transactionElementIds,
  copyElements,
  exportFragment,
  fragmentText,
  importFragment,
  pasteFragment,
  type DiagramDocument,
  type DiagramFragment,
  type PasteOptions,
  type DiagramTransaction,
  type ShapeRegistry,
  type Point,
  type PropertyValue,
  type ElementStyle,
  type Side,
} from "@scalengi/modeling-core";
import type { DiagramEditorProps, DiagramLayoutDirection } from "./editor.js";
import type { DiagramAccess } from "./collaboration.js";
import type { ElementPropertiesExtension } from "./host-extension.js";
import type { TextExtension } from "./properties.js";
import { paletteLibraries } from "./palette.js";
import { FIT_PADDING } from "./canvas-flow.js";
import { freePlace } from "./free-place.js";
import { useKeepFocus } from "./keep-focus.js";
import { visibleCanvasArea } from "./keep-visible.js";

export type DiagramChangeContext = {
  historyGroup?: string;
  basis: DiagramDocument;
};
export type DiagramMode = "select" | "pan" | "connect";
export type DiagramProviderProps = Omit<
  DiagramEditorProps,
  | "onChange"
  | "onSelectNode"
  | "onSelectEdge"
  | "mode"
  | "selectedElementIds"
  | "onSelectionChange"
> & {
  onChange: (
    document: DiagramDocument,
    transaction: DiagramTransaction,
    context?: DiagramChangeContext,
  ) => boolean | void;
  revision?: number;
  mode?: DiagramMode;
  onModeChange?: (mode: DiagramMode) => void;
  /**
   * Centre alignment guides while shapes move, on unless the host turns them off
   * (a user preference, like `minimap`). There is no toolbar switch.
   */
  alignmentGuides?: boolean;
  onAlignmentGuidesChange?: (enabled: boolean) => void;
  /**
   * Shapes the person starred, shown in the palette's « Favoris ». Controlled by
   * the host to keep them per user (Scalengi: in the profile); uncontrolled,
   * they are kept in this browser.
   */
  favoriteShapeIds?: readonly string[];
  onFavoriteShapeIdsChange?: (ids: readonly string[]) => void;
  selectedElementIds?: readonly string[];
  onSelectionChange?: (ids: readonly string[]) => void;
  renderTextProperties?: TextExtension;
  renderElementProperties?: ElementPropertiesExtension;
  onShare?: (document: DiagramDocument) => void;
  className?: string;
  children: ReactNode;
};
export type DiagramController = {
  document: DiagramDocument;
  registry: ShapeRegistry;
  mode: DiagramMode;
  selectedElementIds: readonly string[];
  readOnly: boolean;
  notice: CanvasNoticeMessage;
  dismissNotice: () => void;
  undo: () => boolean;
  redo: () => boolean;
  canUndo: boolean;
  canRedo: boolean;
  clearHistory: () => void;
  libraryOpen: boolean;
  setLibraryOpen: (open: boolean) => void;
  setMode: (mode: DiagramMode) => void;
  alignmentGuides: boolean;
  setAlignmentGuides: (enabled: boolean) => void;
  favoriteShapeIds: readonly string[];
  /** Adds the shape to the favourites, or removes it. */
  toggleFavoriteShape: (shapeId: string) => void;
  /** Automatic route again: no bend points, both ends float. */
  resetRoute: (edgeId: string) => boolean;
  select: (ids: readonly string[]) => void;
  canEdit: (id: string) => boolean;
  canCreate: (shapeId: string) => boolean;
  /** Coordinates are document coordinates; omitted position uses the visible canvas centre. */
  addShape: (shapeId: string, position?: Point) => boolean;
  addAdjacent: (id: string, shapeId: string, side: Side) => boolean;
  connect: (sourceId: string, targetId: string) => boolean;
  rename: (id: string, label: string) => boolean;
  setProperties: (
    id: string,
    properties: Record<string, PropertyValue>,
  ) => boolean;
  setStyle: (id: string, style: ElementStyle) => boolean;
  removeSelection: () => boolean;
  /**
   * The selected shapes with their contents and the links between them, or
   * null when no shape is selected. Holds diagram content only: whatever the
   * host attaches to an element is not part of it.
   */
  copySelection: () => DiagramFragment | null;
  /**
   * Adds copied shapes as one change that can be undone, and selects them.
   * Without a position, they land under the pointer, or at the visible canvas
   * centre when the pointer is elsewhere.
   */
  pasteFragment: (fragment: DiagramFragment, position?: Point) => boolean;
  /** Copies the selected shapes beside themselves, without the clipboard. */
  duplicateSelection: () => boolean;
  /** True when the host gave this library a layout engine that handles the document. */
  canAutoLayout: (libraryId: string) => boolean;
  /**
   * Lays the whole diagram out again with the library's engine, as one change
   * that can be undone. Used by the palette button and by a host after an import.
   */
  autoLayout: (
    libraryId: string,
    direction?: DiagramLayoutDirection,
  ) => Promise<boolean>;
  fitView: () => void;
  /** Use onDragStart on a host palette item; placement remains internal to Modeling. */
  startShapeDrag: (event: DragEvent<HTMLElement>, shapeId: string) => void;
};
type EditorContext = {
  props: DiagramProviderProps;
  controller: DiagramController;
  access: DiagramAccess;
  change: (next: DiagramDocument, basis?: DiagramDocument) => boolean;
  libraryOpen: boolean;
  setLibraryOpen: (open: boolean) => void;
};
/** Controller members that are commands; the others are reactive state. */
type ControllerActions = Omit<
  DiagramController,
  | "document"
  | "registry"
  | "mode"
  | "selectedElementIds"
  | "readOnly"
  | "notice"
  | "canUndo"
  | "canRedo"
  | "alignmentGuides"
  | "favoriteShapeIds"
  | "canEdit"
  | "canCreate"
  | "canAutoLayout"
  | "libraryOpen"
  | "setLibraryOpen"
> & { change: EditorContext["change"] };
const Context = createContext<EditorContext | null>(null);
/** A palette shape being dragged over the canvas, centred on this point. */
export type DropPreview = { shapeId: string; at: Point };
/** Kept apart from the editor context: it changes at every pointer move. */
export const DropPreviewContext = createContext<DropPreview | null>(null);
/**
 * The browser's own drag image is replaced by the shape drawn on the canvas,
 * so a transparent pixel stands in for it.
 */
function hideDragImage(event: DragEvent<HTMLElement>) {
  const blank = window.document.createElement("div");
  blank.style.cssText =
    "position:fixed;top:-10px;left:-10px;width:1px;height:1px;opacity:0";
  window.document.body.appendChild(blank);
  event.dataTransfer.setDragImage(blank, 0, 0);
  setTimeout(() => blank.remove());
}
/** Clipboard format of copied shapes; plain text carries their labels elsewhere. */
const FRAGMENT_TYPE = "application/x-scalengi-diagram-fragment";
/** Distance between two pastes at the same place, so none hides the previous. */
const PASTE_STEP = 24;
const FAVORITES_KEY = "scalengi-modeling:favorite-shapes";
function readFavorites(): readonly string[] {
  try {
    const value: unknown = JSON.parse(
      window.localStorage.getItem(FAVORITES_KEY) ?? "[]",
    );
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string").slice(0, 200)
      : [];
  } catch {
    return [];
  }
}
export function useEditorContext() {
  const value = useContext(Context);
  if (!value) throw new Error("Montez les composants dans un DiagramProvider.");
  return value;
}
/** Public interface deliberately contains no renderer objects or types. */
export function useDiagramEditor(): DiagramController {
  return useEditorContext().controller;
}
export function DiagramProvider(props: DiagramProviderProps) {
  return (
    <ModelingLocaleProvider locale={props.locale} messages={props.messages}>
      <ReactFlowProvider>
        <ControllerProvider {...props} />
      </ReactFlowProvider>
    </ModelingLocaleProvider>
  );
}
function ControllerProvider(props: DiagramProviderProps) {
  const { locale } = useModelingLocale();
  const { document, registry, revision = 0 } = props;
  const flow = useReactFlow();
  const flowStore = useReactFlowStoreApi();
  const root = useRef<HTMLDivElement>(null);
  useKeepFocus(root);
  const [notice, setNotice] = useCanvasNotice();
  const history = useLocalHistory(document, props);
  const historyGroup = useRef<string | undefined>(undefined);
  const [localMode, setLocalMode] = useState<DiagramMode>("select");
  const [localSelection, setLocalSelection] = useState<readonly string[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const mode = props.mode ?? localMode;
  const [localGuides, setLocalGuides] = useState(true);
  const [localFavorites, setLocalFavorites] = useState<readonly string[]>(() =>
    props.favoriteShapeIds === undefined ? readFavorites() : [],
  );
  const favoriteShapeIds = props.favoriteShapeIds ?? localFavorites;
  function toggleFavoriteShape(shapeId: string) {
    const next = favoriteShapeIds.includes(shapeId)
      ? favoriteShapeIds.filter((id) => id !== shapeId)
      : [...favoriteShapeIds, shapeId];
    setLocalFavorites(next);
    if (props.favoriteShapeIds === undefined)
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        /* Storage may be unavailable: favourites last for this editor. */
      }
    props.onFavoriteShapeIdsChange?.(next);
  }
  const alignmentGuides = props.alignmentGuides ?? localGuides;
  function setAlignmentGuides(enabled: boolean) {
    setLocalGuides(enabled);
    props.onAlignmentGuidesChange?.(enabled);
  }
  const selection = props.selectedElementIds ?? localSelection;
  const selectedElementIds = useMemo(
    () =>
      selection.filter(
        (id) =>
          document.nodes.some((n) => n.id === id) ||
          document.edges.some((e) => e.id === id),
      ),
    [selection, document],
  );
  const access = useMemo(
    () => ({
      ...props.access,
      lockedElementIds: [
        ...new Set([
          ...(props.access?.lockedElementIds ?? []),
          ...(props.access?.locks?.map((l) => l.elementId) ?? []),
        ]),
      ],
    }),
    [props.access],
  );
  // Read during render: their identity follows the rights they describe.
  const canEdit = useCallback(
    (id: string) => !access.readOnly && !access.lockedElementIds.includes(id),
    [access],
  );
  const paletteLibraryIds = props.paletteLibraryIds;
  const canCreate = useCallback(
    (shapeId: string) =>
      !access.readOnly &&
      registry.has(shapeId) &&
      paletteLibraries(registry, paletteLibraryIds).includes(
        shapeId.split(":")[0]!,
      ),
    [access, registry, paletteLibraryIds],
  );
  function select(ids: readonly string[]) {
    const next = [...new Set(ids)];
    setLocalSelection(next);
    props.onSelectionChange?.(next);
  }
  function setMode(next: DiagramMode) {
    setLocalMode(next);
    props.onModeChange?.(next);
  }
  function authorize(tx: DiagramTransaction) {
    if (access.readOnly || transactionElementIds(tx).some((id) => !canEdit(id)))
      throw new Error(
        "Modification interdite : lecture seule ou élément verrouillé",
      );
    for (const mutation of tx.mutations)
      if (
        mutation.type === "add" &&
        mutation.kind === "node" &&
        "shapeId" in mutation.element &&
        !canCreate(mutation.element.shapeId)
      )
        throw new Error("Bibliothèque indisponible dans cette palette");
  }
  function commit(tx: DiagramTransaction, basis = document): boolean {
    authorize(tx);
    const merged = applyTransaction({ revision, document }, tx, registry, {
      bpmnRules: props.bpmnGuidance !== false,
    }).document;
    return (
      props.onChange(merged, tx, {
        historyGroup: historyGroup.current,
        basis,
      }) !== false
    );
  }
  function change(next: DiagramDocument, basis = document) {
    try {
      const tx = createTransaction(basis, next, {
        id: crypto.randomUUID(),
        baseRevision: revision,
      });
      if (!tx) return true;
      if (!commit(tx, basis)) return false;
      history.record(tx, historyGroup.current);
      setNotice("");
      return true;
    } catch (error) {
      setNotice(noticeOf(error, "Modification incohérente"));
      return false;
    }
  }
  function moveHistory(direction: "undo" | "redo") {
    try {
      const changed = history.run(direction, revision, authorize, (tx) =>
        commit(tx),
      );
      if (changed) {
        historyGroup.current = undefined;
        setNotice("");
      }
      return changed;
    } catch (error) {
      setNotice(noticeOf(error, "Action impossible"));
      return false;
    }
  }
  function perform(operation: () => DiagramDocument) {
    try {
      return change(operation());
    } catch (error) {
      setNotice(noticeOf(error, "Action impossible"));
      return false;
    }
  }
  function addShape(shapeId: string, position?: Point) {
    if (!canCreate(shapeId)) {
      setNotice("Création interdite ou bibliothèque indisponible");
      return false;
    }
    const point = position ?? canvasCentre();
    const size = registry.get(shapeId)!.defaultSize;
    const wanted = {
      x: point.x - size.width / 2,
      y: point.y - size.height / 2,
    };
    return keepView(() =>
      perform(() =>
        addNode(
          document,
          registry,
          shapeId,
          position
            ? wanted
            : freePlace(document, registry, shapeId, wanted, visibleArea()),
        ),
      ),
    );
  }
  /**
   * The canvas frames the first elements it receives, for a host that loads its
   * diagram late. Elements added by hand to an empty diagram are already where
   * the person put them: the view stays, instead of zooming in on them.
   */
  function keepView(add: () => boolean): boolean {
    const store = flowStore.optionsStore;
    const { fitViewQueued } = store.getState();
    if (document.nodes.length || !fitViewQueued) return add();
    store.setState({ fitViewQueued: false });
    const added = add();
    if (!added) store.setState({ fitViewQueued });
    return added;
  }
  /** The canvas a person sees between the panels, in document coordinates. */
  function visibleArea() {
    const canvas = root.current?.querySelector(".sd-canvas-area, .sd-editor");
    const plain = ({ left, top, right, bottom }: DOMRect) => ({
      left,
      top,
      right,
      bottom,
    });
    const area = canvas
      ? visibleCanvasArea(
          plain(canvas.getBoundingClientRect()),
          [
            ...root.current!.querySelectorAll(
              "[data-diagram-inspector], .sd-toolbar-anchor",
            ),
          ].map((panel) => plain(panel.getBoundingClientRect())),
        )
      : { left: 0, top: 0, right: 800, bottom: 600 };
    const start = flow.screenToFlowPosition({ x: area.left, y: area.top });
    const end = flow.screenToFlowPosition({ x: area.right, y: area.bottom });
    return {
      x: start.x,
      y: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
    };
  }
  /** Document coordinates of the visible canvas centre. */
  function canvasCentre(): Point {
    const bounds = root.current
      ?.querySelector(".sd-canvas-area, .sd-editor")
      ?.getBoundingClientRect();
    return flow.screenToFlowPosition({
      x: (bounds?.left ?? 0) + (bounds?.width ?? 800) / 2,
      y: (bounds?.top ?? 0) + (bounds?.height ?? 600) / 2,
    });
  }
  // Last pointer place over the canvas, in screen pixels; null elsewhere.
  const pointer = useRef<Point | null>(null);
  const lastPaste = useRef<{ at: Point; times: number } | null>(null);
  function paste(fragment: DiagramFragment, options: PasteOptions) {
    try {
      const pasted = pasteFragment(document, registry, fragment, options);
      historyGroup.current = undefined;
      if (!keepView(() => change(pasted.document))) return false;
      select(pasted.elementIds);
      return true;
    } catch (error) {
      setNotice(noticeOf(error, "Action impossible"));
      return false;
    }
  }
  function pasteAt(fragment: DiagramFragment, position?: Point) {
    if (position) return paste(fragment, { at: position });
    const at = pointer.current
      ? flow.screenToFlowPosition(pointer.current)
      : canvasCentre();
    const last = lastPaste.current;
    const times =
      last && Math.hypot(last.at.x - at.x, last.at.y - at.y) < 4
        ? last.times + 1
        : 0;
    const step = times * PASTE_STEP;
    const done = paste(fragment, { at: { x: at.x + step, y: at.y + step } });
    if (done) lastPaste.current = { at, times };
    return done;
  }
  function duplicateSelection() {
    const fragment = copyElements(document, selectedElementIds);
    return (
      !!fragment &&
      paste(fragment, { offset: { x: PASTE_STEP, y: PASTE_STEP } })
    );
  }
  /** Copy and cut use the browser's own events: no permission is needed. */
  function writeClipboard(event: ClipboardEvent<HTMLElement>): boolean {
    if (event.defaultPrevented || nativeTextTarget(event.target)) return false;
    // Text selected in a panel of the editor is what the person wants to copy.
    const text = window.getSelection();
    if (text?.toString() && root.current?.contains(text.anchorNode))
      return false;
    const fragment = copyElements(document, selectedElementIds);
    if (!fragment) return false;
    try {
      event.clipboardData.setData(FRAGMENT_TYPE, exportFragment(fragment));
      event.clipboardData.setData("text/plain", fragmentText(fragment));
    } catch (error) {
      setNotice(noticeOf(error, "Action impossible"));
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    lastPaste.current = null;
    return true;
  }
  function readClipboard(event: ClipboardEvent<HTMLElement>) {
    if (event.defaultPrevented || nativeTextTarget(event.target)) return;
    const raw = event.clipboardData.getData(FRAGMENT_TYPE);
    if (!raw) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      pasteAt(importFragment(raw, registry));
    } catch (error) {
      setNotice(noticeOf(error, "Action impossible"));
    }
  }
  function trackPointer(event: ReactPointerEvent<HTMLElement>) {
    const over = event.target instanceof Element ? event.target : null;
    pointer.current = over?.closest(
      ".react-flow__pane, .react-flow__node, .react-flow__edge, .react-flow__viewport",
    )
      ? { x: event.clientX, y: event.clientY }
      : null;
  }
  function startShapeDrag(event: DragEvent<HTMLElement>, shapeId: string) {
    if (!canCreate(shapeId)) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData("application/x-scalengi-diagram-shape", shapeId);
    event.dataTransfer.effectAllowed = "copy";
    dragged.current = shapeId;
    hideDragImage(event);
    event.currentTarget.addEventListener("dragend", endShapeDrag, {
      once: true,
    });
  }
  // The dragged shape is shown where it will land, at the canvas zoom.
  const dragged = useRef<string | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const endShapeDrag = useCallback(() => {
    dragged.current = null;
    setDropPreview(null);
  }, []);
  function previewDrop(event: DragEvent<HTMLElement>) {
    const shapeId = dragged.current;
    if (!shapeId) return;
    const over = event.target instanceof Element ? event.target : null;
    const at = flow.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    setDropPreview((current) =>
      !over?.closest(".react-flow__pane, .react-flow__node, .react-flow__edge")
        ? null
        : current?.shapeId === shapeId &&
            current.at.x === at.x &&
            current.at.y === at.y
          ? current
          : { shapeId, at },
    );
  }
  function fitView() {
    void flow.fitView({
      padding: FIT_PADDING,
      duration: reducedMotion(root.current) ? 0 : 300,
    });
  }
  const engines = props.autoLayout;
  // Libraries whose engine can lay out the current document.
  const layoutLibraries = useMemo(
    () =>
      Object.entries(engines ?? {}).flatMap(([id, engine]) => {
        try {
          return engine.canLayout(document, registry) ? [id] : [];
        } catch {
          return [];
        }
      }),
    [engines, document, registry],
  );
  const canAutoLayout = useCallback(
    (libraryId: string) => layoutLibraries.includes(libraryId),
    [layoutLibraries],
  );
  /** The orientation of the first pool, else left to right. */
  function currentDirection(): DiagramLayoutDirection {
    const pool = document.nodes.find(
      (n) => n.properties?.["bpmn:isHorizontal"] !== undefined,
    );
    return pool?.properties?.["bpmn:isHorizontal"] === false
      ? "vertical"
      : "horizontal";
  }
  async function autoLayout(libraryId: string, direction = currentDirection()) {
    const engine = engines?.[libraryId];
    if (!engine || !canAutoLayout(libraryId)) return false;
    if (access.readOnly) {
      setNotice("Modification interdite : lecture seule ou élément verrouillé");
      return false;
    }
    // Edits made while the engine runs are kept: the change is computed from this basis.
    const basis = document;
    try {
      const { document: next } = await engine.layout(basis, registry, {
        direction,
      });
      historyGroup.current = undefined;
      const changed = change(next, basis);
      if (changed) requestAnimationFrame(fitView);
      return changed;
    } catch (error) {
      setNotice(noticeOf(error, "Mise en forme impossible"));
      return false;
    }
  }
  // Actions keep one identity for the life of the editor; state stays reactive.
  const actions = useStableCallbacks<ControllerActions>({
    dismissNotice: () => setNotice(""),
    undo: () => moveHistory("undo"),
    redo: () => moveHistory("redo"),
    clearHistory: () => history.clearHistory(),
    select,
    setMode,
    setAlignmentGuides,
    toggleFavoriteShape,
    resetRoute: (edgeId) =>
      perform(() =>
        updateEdgeRoute(document, edgeId, {
          waypoints: null,
          sourceAnchor: null,
          targetAnchor: null,
        }),
      ),
    addShape,
    startShapeDrag,
    addAdjacent: (id, shapeId, side) =>
      canCreate(shapeId) &&
      perform(() => addAdjacent(document, registry, id, shapeId, side)),
    connect: (source, target) =>
      perform(() =>
        connectElements(document, {
          sourceNodeId: source,
          targetNodeId: target,
        }),
      ),
    rename: (id, label) => perform(() => renameNode(document, id, label)),
    setStyle: (id, style) =>
      perform(() => setElementStyle(document, id, style)),
    setProperties: (id, properties) =>
      perform(() => ({
        ...document,
        nodes: document.nodes.map((n) =>
          n.id === id
            ? { ...n, properties: { ...n.properties, ...properties } }
            : n,
        ),
        edges: document.edges.map((e) =>
          e.id === id
            ? { ...e, properties: { ...e.properties, ...properties } }
            : e,
        ),
      })),
    copySelection: () => copyElements(document, selectedElementIds),
    pasteFragment: pasteAt,
    duplicateSelection,
    removeSelection: () =>
      perform(() => {
        let next = document;
        for (const id of selectedElementIds) {
          if (next.nodes.some((n) => n.id === id)) next = removeNode(next, id);
          else if (next.edges.some((e) => e.id === id))
            next = removeEdge(next, id);
        }
        return next;
      }),
    autoLayout,
    fitView,
    change,
  });
  const readOnly = !!access.readOnly;
  const canUndo = history.canUndo && !readOnly;
  const canRedo = history.canRedo && !readOnly;
  const controller = useMemo<DiagramController>(() => {
    const { change: _change, ...commands } = actions;
    return {
      ...commands,
      document,
      registry,
      mode,
      selectedElementIds,
      readOnly,
      notice,
      canUndo,
      canRedo,
      alignmentGuides,
      favoriteShapeIds,
      canEdit,
      canCreate,
      canAutoLayout,
      libraryOpen,
      setLibraryOpen,
    };
  }, [
    actions,
    document,
    registry,
    mode,
    selectedElementIds,
    readOnly,
    notice,
    canUndo,
    canRedo,
    alignmentGuides,
    favoriteShapeIds,
    canEdit,
    canCreate,
    canAutoLayout,
    libraryOpen,
  ]);
  const context = useMemo(
    () => ({
      props,
      controller,
      access,
      change: actions.change,
      libraryOpen,
      setLibraryOpen,
    }),
    [props, controller, access, actions, libraryOpen],
  );
  return (
    <Context.Provider value={context}>
      <div
        ref={root}
        lang={locale}
        tabIndex={-1}
        className={`sd-workbench ${props.className ?? ""}`}
        onFocusCapture={(event) => {
          if (nativeTextTarget(event.target))
            historyGroup.current = crypto.randomUUID();
        }}
        onBlurCapture={() => {
          historyGroup.current = undefined;
        }}
        onPointerDownCapture={(event) => {
          if (
            event.target instanceof Element &&
            !event.target.closest(
              "input,textarea,select,button,a,[contenteditable]",
            )
          )
            root.current?.focus({ preventScroll: true });
        }}
        onKeyDown={(event) => {
          if (
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            nativeTextTarget(event.target) ||
            event.altKey ||
            !(event.ctrlKey || event.metaKey)
          )
            return;
          const key = event.key.toLowerCase();
          if (key === "d" && !event.shiftKey && !access.readOnly) {
            // Instead of the browser's bookmark, only when shapes are selected.
            if (!controller.copySelection()) return;
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) controller.duplicateSelection();
            return;
          }
          if (key === "a" && !event.shiftKey) {
            // The diagram, instead of the text of the page around it.
            event.preventDefault();
            event.stopPropagation();
            window.getSelection()?.removeAllRanges();
            controller.select([
              ...document.nodes.map((n) => n.id),
              ...document.edges.map((e) => e.id),
            ]);
            return;
          }
          if (key !== "z" && key !== "y") return;
          if (props.history === false) return;
          event.preventDefault();
          event.stopPropagation();
          if (key === "y" || event.shiftKey) controller.redo();
          else controller.undo();
        }}
        onPointerMove={trackPointer}
        onPointerLeave={() => {
          pointer.current = null;
        }}
        onCopy={writeClipboard}
        onCut={(event) => {
          if (!access.readOnly && writeClipboard(event))
            controller.removeSelection();
        }}
        onPaste={readClipboard}
        onDragOver={(event) => {
          if (
            !access.readOnly &&
            event.dataTransfer.types.includes(
              "application/x-scalengi-diagram-shape",
            )
          ) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            previewDrop(event);
          }
        }}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          )
            setDropPreview(null);
        }}
        onDrop={(event) => {
          const shapeId = event.dataTransfer.getData(
            "application/x-scalengi-diagram-shape",
          );
          endShapeDrag();
          if (!shapeId || !canCreate(shapeId)) return;
          event.preventDefault();
          addShape(
            shapeId,
            flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
          );
        }}
      >
        <DropPreviewContext.Provider value={dropPreview}>
          {props.children}
        </DropPreviewContext.Provider>
      </div>
    </Context.Provider>
  );
}
