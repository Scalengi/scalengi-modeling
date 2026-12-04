import { ModelingError } from "./diagnostics.js";
import type { ShapeAppearance } from "./appearance.js";
export type ElementStyle = {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
  opacity?: number;
  textColor?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  textAlign?: "left" | "center" | "right";
  routing?: "smoothstep" | "straight" | "default";
  animated?: boolean;
};
export type Point = { x: number; y: number };
/** Point relative to a shape's bounds: {x: 0, y: 0} top-left, {x: 1, y: 1} bottom-right. */
export type RelativeAnchor = { x: number; y: number };
export type Size = { width: number; height: number };
export type PropertyValue = string | number | boolean | null;

/**
 * Text read from an occurrence property and drawn beside the shape, such as
 * a GRAFCET transition number on the left or an action condition on top.
 * A boolean property shows `whenTrue` while it is true.
 */
export type VisualCaption = {
  key: string;
  placement: "left" | "right" | "top" | "bottom";
  prefix?: string;
  suffix?: string;
  whenTrue?: string;
  label?: string;
};

export type PropertyField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "boolean" | "select";
  options?: readonly { value: string; label: string }[];
};

export type DiagramNode = {
  parentId?: string;
  /** Host whose outline this node sits on; it moves and is removed with it. */
  attachedToId?: string;
  id: string;
  shapeId: string;
  label: string;
  position: Point;
  size: Size;
  properties: Record<string, PropertyValue>;
  style?: ElementStyle;
  /**
   * How far the text drawn outside the shape (under an event, a gateway or a
   * data item) was moved from its default place, in diagram pixels.
   */
  labelOffset?: Point;
};

/** Where a link's text sits: along the route, on the line or beside it. */
export type LinkLabelPosition = {
  along: "start" | "middle" | "end";
  /** Beside the line rather than over it. */
  beside: boolean;
  /** Moved by hand from that place, in diagram pixels. */
  offset?: Point;
};

export type DiagramEdge = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  /** Historical fixed side ("top", "right", "bottom", "left"); read as the middle of that side. */
  sourcePort?: string;
  targetPort?: string;
  /** Precise attachment on the source outline; absent means the end floats along the outline. */
  sourceAnchor?: RelativeAnchor;
  targetAnchor?: RelativeAnchor;
  /** Bend points in diagram coordinates, from source to target. */
  waypoints?: Point[];
  kind: string;
  label: string;
  /** Absent: the text sits over the middle of the line. */
  labelPosition?: LinkLabelPosition;
  properties: Record<string, PropertyValue>;
  style?: ElementStyle;
};

export type DiagramDocument = {
  schemaVersion: 1;
  id: string;
  title: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};

export type SemanticIssue = {
  code: string;
  elementId: string;
  message: string;
};
export type DiagramRule = (
  document: DiagramDocument,
  registry: ShapeRegistry,
) => readonly SemanticIssue[];
export type RelationMarkerKind =
  | "circle"
  | "filled-circle"
  | "diamond"
  | "filled-diamond"
  | "arrow"
  | "filled-arrow"
  | "triangle";
/** Text drawn beside one end of a link: `primary` on one side of the line, `secondary` on the other. */
export type RelationEndLabel = { primary?: string; secondary?: string };
export type RelationVisual = {
  line?: "solid" | "dashed" | "dotted";
  start?: RelationMarkerKind | "none";
  end?: RelationMarkerKind | "none";
  /** Keyword drawn with the link label, for instance «use». */
  keyword?: string;
  /** End adornments such as role names and multiplicities. */
  endLabels?: { source?: RelationEndLabel; target?: RelationEndLabel };
};
/** One line of a compartment; styling follows the notation, never free markup. */
export type CompartmentLine = {
  text: string;
  underline?: boolean;
  italic?: boolean;
};
/**
 * Name compartment plus optional list compartments, computed from the
 * occurrence. The renderer draws the dividers; documents never carry markup.
 */
export type CompartmentLayout = {
  /** Keywords shown above the name, without guillemets: `interface`. */
  keywords?: readonly string[];
  italicName?: boolean;
  underlineName?: boolean;
  sections: readonly {
    key: string;
    title?: string;
    lines: readonly CompartmentLine[];
  }[];
};
export type RelationDefinition = {
  id: string;
  title: string;
  targets: readonly string[];
  acyclic?: boolean;
  visual?: RelationVisual;
};
export type ShapeDefinition = {
  /** Reuse Scalengi drawing tokens while keeping this notation’s geometry. */
  appearance?: ShapeAppearance;
  libraryTitle?: string;
  relations?: readonly RelationDefinition[];
  edgeVisual?: (
    document: DiagramDocument,
    edge: DiagramEdge,
    registry: ShapeRegistry,
    nodesById?: ReadonlyMap<string, DiagramNode>,
  ) => RelationVisual;

  validateSemantics?: DiagramRule;
  /**
   * Label and properties of a new occurrence (numbering…), computed from the
   * document it joins. Applies only when the caller gives no label.
   */
  initialContent?: (
    document: DiagramDocument,
    registry: ShapeRegistry,
  ) => { label?: string; properties?: Record<string, PropertyValue> };
  /** Compartmented presentation (UML classifiers): name band then lists. */
  compartments?: (node: DiagramNode) => CompartmentLayout;
  id: string;
  title: string;
  category: string;
  /** `bar`: a thin line whose links meet its horizontal centre line. */
  kind: "rounded" | "diamond" | "ellipse" | "note" | "custom" | "bar";
  defaultSize: Size;
  color: string;
  /** Portable visual hint: the React adapter renders these primitives without pack-specific branches. */
  visual?: {
    frame:
      | "card"
      | "pill"
      | "hexagon"
      | "document"
      | "component"
      | "cube"
      | "octagon"
      | "group"
      | "rectangle"
      | "actor"
      | "stack"
      | "ellipse"
      | "cylinder"
      | "chevron"
      | "parallelogram"
      | "flag"
      | "package"
      | "compartment"
      | "wave-document"
      | "event"
      | "annotation"
      // GRAFCET (IEC 60848) symbols.
      | "step"
      | "initial-step"
      | "macro-step"
      | "encapsulating-step"
      | "initial-encapsulating-step"
      | "transition"
      | "source-transition"
      | "sink-transition"
      | "single-junction"
      | "double-junction"
      | "action"
      | "conditional-action"
      | "activation-action"
      | "deactivation-action"
      | "event-action"
      | "forcing-order"
      | "reference"
      | "frame"
      | "quotation";
    /** Occurrence properties drawn around the shape. */
    captions?: readonly VisualCaption[];
    /** Fixed vector notation symbol; never executable markup from a document. */
    symbol?: string;
    /** Legacy custom-pack icon support. Built-in notation packs use geometry. */
    icon?: string;
    layout?: "actor" | "column" | "architecture";
    heading?: string;
    detailFields?: readonly string[];
    externalProperty?: string;
    fill: string;
  };
  marker?:
    | "end"
    | "intermediate"
    | "exclusive"
    | "parallel"
    | "inclusive"
    | "user"
    | "service"
    | "data"
    | "manual"
    | "script"
    | "rule"
    | "send"
    | "receive"
    | "complex"
    | "event-based"
    | "timer"
    | "signal"
    | "error"
    | "escalation"
    | "terminate"
    | "conditional"
    | "link"
    | "compensation"
    | "cancel"
    | "subprocess";
  markerPosition?: "corner" | "center";
  markerFilled?: boolean;
  propertyMarkers?: readonly {
    key: string;
    value: PropertyValue;
    icon: "loop" | "parallel" | "sequential" | "compensation";
    label: string;
  }[];
  family?: string;
  paletteHidden?: boolean;
  variantGroup?: string;
  eventDefinition?: string;
  semanticType?: string;
  container?: {
    accepts: readonly string[];
    /** Band reserved for the title: on the left, or on top when vertical. */
    headerSize: number;
    partitionShapeId?: string;
    /**
     * Vertical layout while a property holds this value: title band on top,
     * partitions side by side. A partition follows the layout of its parent.
     */
    vertical?: { key: string; value: PropertyValue; headerSize: number };
  };
  requiredParent?: readonly string[];
  /**
   * Shapes that sit on the outline of a host (families or shape ids).
   * `required`: the shape only exists attached. Dropping it on a host's
   * outline switches to `attachedShapeId`; leaving every outline switches to
   * `detachedShapeId`.
   */
  attachment?: {
    hosts: readonly string[];
    required?: boolean;
    attachedShapeId?: string;
    detachedShapeId?: string;
  };
  /** Outline drawn dashed while a property holds this value. */
  dashedWhen?: { key: string; value: PropertyValue };
  propertyFields?: readonly PropertyField[];
  edgePropertyFields?: readonly PropertyField[];
};

export type ShapeRegistry = ReadonlyMap<string, ShapeDefinition>;

export type DiagramLibrary = {
  id: string;
  version: string;
  title: string;
  shapes: readonly ShapeDefinition[];
};

export function createShapeRegistry(
  definitions: readonly ShapeDefinition[],
): ShapeRegistry {
  const registry = new Map<string, ShapeDefinition>();
  for (const definition of definitions) {
    if (!/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(definition.id)) {
      throw new ModelingError(
        "core.invalid-shape-identifier",
        "Identifiant de forme invalide : {id}",
        { id: definition.id },
      );
    }
    if (registry.has(definition.id)) {
      throw new ModelingError(
        "core.shape-declared-more-than-once",
        "Forme déclarée plusieurs fois : {id}",
        { id: definition.id },
      );
    }
    registry.set(
      definition.id,
      Object.freeze({
        ...definition,
        defaultSize: { ...definition.defaultSize },
      }),
    );
  }
  return registry;
}

export function createRegistryFromLibraries(
  libraries: readonly DiagramLibrary[],
): ShapeRegistry {
  const ids = new Set<string>();
  const shapes: ShapeDefinition[] = [];
  for (const library of libraries) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(library.id) ||
      !library.version ||
      ids.has(library.id)
    )
      throw new ModelingError(
        "core.invalid-library",
        "Bibliothèque invalide : {id}",
        { id: library.id },
      );
    ids.add(library.id);
    for (const shape of library.shapes) {
      if (!shape.id.startsWith(`${library.id}:`))
        throw new ModelingError(
          "core.shape-outside-library",
          "Forme hors bibliothèque : {id}",
          { id: shape.id },
        );
      shapes.push({ ...shape, libraryTitle: library.title });
    }
  }
  return createShapeRegistry(shapes);
}

export const basicLibrary: DiagramLibrary = {
  id: "core",
  version: "0.1.0",
  title: "Essentiel",
  shapes: [
    {
      id: "core:activity",
      title: "Activité",
      category: "Essentiel",
      kind: "rounded",
      defaultSize: { width: 140, height: 60 },
      color: "#3863e8",
    },
    {
      id: "core:decision",
      title: "Décision",
      category: "Essentiel",
      kind: "diamond",
      defaultSize: { width: 90, height: 90 },
      color: "#a96ff0",
    },
    {
      id: "core:event",
      title: "Événement",
      category: "Essentiel",
      kind: "ellipse",
      defaultSize: { width: 70, height: 70 },
      color: "#1daba5",
    },
    {
      id: "core:note",
      title: "Note",
      category: "Essentiel",
      kind: "note",
      defaultSize: { width: 198, height: 112 },
      color: "#e5a542",
    },
  ],
};
export const basicShapes = createRegistryFromLibraries([basicLibrary]);

export function createDocument(title = "Nouveau diagramme"): DiagramDocument {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    title,
    nodes: [],
    edges: [],
  };
}
