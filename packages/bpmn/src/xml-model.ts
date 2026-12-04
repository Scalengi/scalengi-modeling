import {
  diagnostic,
  ModelingError,
  uniqueDiagnostics,
  type ModelingDiagnostic,
  assertXmlInput,
} from "@scalengi/modeling-core";
import { DOMParser, XMLSerializer, DOMImplementation } from "@xmldom/xmldom";
export interface Element {
  $type: string;
  id: string;
  name?: string;
  rootElements?: Element[];
  flowElements?: Element[];
  diagrams?: Element[];
  plane?: Element;
  planeElement?: Element[];
  bpmnElement?: Element;
  bounds?: { x: number; y: number; width: number; height: number };
  sourceRef?: Element;
  targetRef?: Element;
  [key: string]: unknown;
}
const namespaces: Record<string, string> = {
  bpmn: "http://www.omg.org/spec/BPMN/20100524/MODEL",
  bpmndi: "http://www.omg.org/spec/BPMN/20100524/DI",
  dc: "http://www.omg.org/spec/DD/20100524/DC",
  di: "http://www.omg.org/spec/DD/20100524/DI",
  xsi: "http://www.w3.org/2001/XMLSchema-instance",
};
/** The OMG's non-normative « BPMN in Color » vocabulary, read and written. */
export const colorNamespace =
  "http://www.omg.org/spec/BPMN/non-normative/color/1.0";
/** An older vocabulary some modelers still write for the same colors. */
const legacyColorNamespace = "http://bpmn.io/schema/bpmn/biocolor/1.0";
export type DiagramColors = { fill?: string; stroke?: string; text?: string };
/**
 * Colors a modeler stored on a shape, a link or a text. Only plain hex colors
 * are kept (#rgb is widened); anything else stays with the source tool.
 */
function colorAttribute(
  namespace: string | null,
  name: string,
  value: string,
): DiagramColors | undefined {
  const role =
    namespace === colorNamespace
      ? (
          {
            "background-color": "fill",
            "border-color": "stroke",
            color: "text",
          } as const
        )[name]
      : namespace === legacyColorNamespace
        ? ({ fill: "fill", stroke: "stroke" } as const)[name]
        : undefined;
  if (!role) return undefined;
  const hex = value.trim().toLowerCase();
  const color = /^#[0-9a-f]{6}$/.test(hex)
    ? hex
    : /^#[0-9a-f]{3}$/.test(hex)
      ? `#${[...hex.slice(1)].map((c) => c + c).join("")}`
      : undefined;
  // A recognised color attribute with an unusable value is simply dropped.
  return color ? { [role]: color } : {};
}
const referenceAttributes = new Set([
  "sourceRef",
  "targetRef",
  "processRef",
  "bpmnElement",
  "default",
  "attachedToRef",
  "dataObjectRef",
  "dataStoreRef",
  "messageRef",
  "signalRef",
  "errorRef",
  "escalationRef",
  "categoryValueRef",
]);
const referenceChildren = new Set([
  "incoming",
  "outgoing",
  "flowNodeRef",
  "dataInputRefs",
  "dataOutputRefs",
  "categoryValueRef",
]);
const manyKeys = new Set([
  "rootElements",
  "flowElements",
  "diagrams",
  "planeElement",
  "laneSets",
  "lanes",
  "participants",
  "messageFlows",
  "documentation",
  "eventDefinitions",
  "waypoint",
  "artifacts",
  "dataInputAssociation",
  "dataOutputAssociation",
  "property",
  "dataInput",
  "dataOutput",
  "inputSet",
  "outputSet",
  "categoryValue",
]);
/**
 * Child elements in the order the BPMN 2.0 schema sequences them. One global
 * ranking works because no two element types order these keys differently.
 */
const childOrder = [
  "documentation",
  "rootElements",
  "participants",
  "messageFlows",
  "categoryValue",
  "lanes",
  "flowNodeRef",
  "incoming",
  "outgoing",
  "property",
  "dataInput",
  "dataOutput",
  "dataInputAssociation",
  "dataOutputAssociation",
  "inputSet",
  "outputSet",
  "loopCharacteristics",
  // A process writes none of the activity keys above; a sub-process writes
  // them before its own content.
  "laneSets",
  "flowElements",
  "artifacts",
  "eventDefinitions",
  "script",
  "text",
  "conditionExpression",
  "sourceRef",
  "targetRef",
  "diagrams",
  "plane",
  "planeElement",
  "bounds",
  "waypoint",
];
const rank = (key: string) => {
  const i = childOrder.indexOf(key);
  return i < 0 ? childOrder.length : i;
};
// Inside data associations, BPMN writes source/target references as child elements.
const associationTypes = new Set([
  "bpmn:DataInputAssociation",
  "bpmn:DataOutputAssociation",
]);
const wrapperTypes: Record<string, string> = {
  plane: "bpmndi:BPMNPlane",
  bounds: "dc:Bounds",
  waypoint: "dc:Point",
  conditionExpression: "bpmn:FormalExpression",
  loopCondition: "bpmn:FormalExpression",
  loopCardinality: "bpmn:FormalExpression",
  timeDate: "bpmn:FormalExpression",
  timeDuration: "bpmn:FormalExpression",
  timeCycle: "bpmn:FormalExpression",
  condition: "bpmn:FormalExpression",
};
const booleans = new Set([
  "isExecutable",
  "isForCompensation",
  "testBefore",
  "isSequential",
  "isHorizontal",
  "isExpanded",
  "isInterrupting",
  "cancelActivity",
  "triggeredByEvent",
  "instantiate",
  "parallelMultiple",
  "isCollection",
]);
const numbers = new Set(["x", "y", "width", "height"]);
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);
/** Children of a process that are flow elements; the rest keep their own key. */
const flowElementName =
  /(^task|Task|Event|Gateway|^subProcess|^transaction|^adHocSubProcess|^callActivity|^sequenceFlow|^dataObject|^dataObjectReference|^dataStoreReference|Choreography|^choreographyTask)$/;
function childKey(parent: Element, local: string): string {
  if (local === "documentation") return "documentation";
  if (local === "BPMNDiagram") return "diagrams";
  if (local === "BPMNPlane") return "plane";
  if (local === "Bounds") return "bounds";
  if (local === "BPMNLabel") return "label";
  if (["BPMNShape", "BPMNEdge"].includes(local)) return "planeElement";
  if (local === "laneSet") return "laneSets";
  if (local === "lane") return "lanes";
  if (local === "participant") return "participants";
  if (local === "messageFlow") return "messageFlows";
  if (local.endsWith("EventDefinition")) return "eventDefinitions";
  if (local.endsWith("LoopCharacteristics")) return "loopCharacteristics";
  if (local === "dataInputAssociation" || local === "dataOutputAssociation")
    return local;
  if (parent.$type === "bpmn:Definitions") return "rootElements";
  // Collaborations carry artifacts too (annotations drawn outside the pools).
  if (
    parent.$type === "bpmn:Collaboration" &&
    ["textAnnotation", "group", "association"].includes(local)
  )
    return "artifacts";
  if (
    [
      "bpmn:Process",
      "bpmn:SubProcess",
      "bpmn:Transaction",
      "bpmn:AdHocSubProcess",
    ].includes(parent.$type)
  )
    return ["textAnnotation", "group", "association"].includes(local)
      ? "artifacts"
      : flowElementName.test(local)
        ? "flowElements"
        : local;
  return local;
}
/** Scalengi XML graph reader/writer. XML DOM is generic; BPMN vocabulary and validation live here. */
export default class BpmnXmlGraph {
  create(type: string, attributes: Record<string, unknown> = {}): Element {
    return { $type: type, ...attributes } as Element;
  }
  async fromXML(
    source: string,
  ): Promise<{ rootElement: Element; warnings: ModelingDiagnostic[] }> {
    assertXmlInput(source);
    const errors: string[] = [];
    const dom = new DOMParser({
      onError: (_level, message) => {
        errors.push(message);
      },
    }).parseFromString(source, "application/xml");
    if (errors.length || !dom.documentElement)
      throw new ModelingError("bpmn.malformed-xml", "XML mal formé");
    const ids = new Map<string, Element>();
    const pending: {
      element: Element;
      key: string;
      id: string;
      many: boolean;
    }[] = [];
    let count = 0;
    const warnings: ModelingDiagnostic[] = [];
    const read = (xml: globalThis.Element, depth: number): Element => {
      if (++count > 100000 || depth > 128)
        throw new ModelingError(
          "bpmn.xml-structure-too-large",
          "Structure XML trop grande",
        );
      const prefix = Object.keys(namespaces).find(
        (p) => namespaces[p] === xml.namespaceURI,
      );
      if (!prefix || prefix === "xsi")
        throw new ModelingError(
          "bpmn.unsupported-xml-namespace",
          "Espace XML non pris en charge : {namespaceURI}",
          { namespaceURI: String(xml.namespaceURI) },
        );
      // Label styles only set fonts; the editor draws its own. A label's
      // bounds are read: they say where the text was placed.
      if (xml.localName === "BPMNLabelStyle")
        return this.create("bpmndi:" + xml.localName);
      const local = xml.localName;
      const type =
        wrapperTypes[local] ??
        `${prefix}:${prefix === "bpmn" ? upper(local) : local}`;
      const element = this.create(type);
      for (let i = 0; i < xml.attributes.length; i++) {
        const a = xml.attributes.item(i)!;
        if (a.namespaceURI === "http://www.w3.org/2000/xmlns/") continue;
        if (a.namespaceURI === namespaces.xsi && a.localName === "type") {
          // Expressions are read as text whatever their declared type; other
          // declared types belong to the tool that wrote the file.
          continue;
        }
        const color = colorAttribute(a.namespaceURI, a.localName, a.value);
        if (color && /^bpmndi:BPMN(Shape|Edge|Label)$/.test(type)) {
          element.$colors = {
            ...(element.$colors as DiagramColors | undefined),
            ...color,
          };
          continue;
        }
        if (a.namespaceURI) {
          // Attributes from other namespaces belong to the editor that wrote
          // the file (execution platform…); they carry no BPMN meaning, so
          // leaving them out loses nothing worth a message.
          continue;
        }
        if (["__proto__", "constructor", "prototype", "$type"].includes(a.name))
          throw new ModelingError(
            "bpmn.forbidden-xml-attribute",
            "Attribut XML interdit",
          );
        if (referenceAttributes.has(a.name)) {
          pending.push({ element, key: a.name, id: a.value, many: false });
          continue;
        }
        if (booleans.has(a.name)) {
          if (!["true", "false", "0", "1"].includes(a.value))
            throw new ModelingError(
              "bpmn.invalid-boolean",
              "Booléen BPMN invalide",
            );
          element[a.name] = a.value === "true" || a.value === "1";
        } else if (numbers.has(a.name)) {
          const value = Number(a.value);
          if (!Number.isFinite(value) || !a.value.trim())
            throw new ModelingError(
              "bpmn.invalid-xml-number",
              "Nombre XML invalide",
            );
          element[a.name] = value;
        } else element[a.name] = a.value;
      }
      if (element.id) {
        if (ids.has(element.id))
          throw new ModelingError(
            "bpmn.duplicate-identifier",
            "Identifiant BPMN dupliqué",
          );
        ids.set(element.id, element);
      }
      for (let i = 0; i < xml.childNodes.length; i++) {
        const child = xml.childNodes.item(i)!;
        if (child.nodeType !== 1) continue;
        const tag = child as unknown as globalThis.Element;
        if (
          !Object.entries(namespaces).some(
            ([p, uri]) => p !== "xsi" && uri === tag.namespaceURI,
          )
        ) {
          // Elements of another vocabulary belong to the tool that wrote them.
          continue;
        }
        // Execution settings and properties of the tool that wrote the file.
        if (
          tag.localName === "extensionElements" &&
          tag.namespaceURI === namespaces.bpmn
        )
          continue;
        if (
          referenceChildren.has(tag.localName) &&
          tag.namespaceURI === namespaces.bpmn
        ) {
          pending.push({
            element,
            key: tag.localName,
            id: tag.textContent?.trim() ?? "",
            many: true,
          });
          continue;
        }
        if (
          associationTypes.has(type) &&
          ["sourceRef", "targetRef"].includes(tag.localName) &&
          tag.namespaceURI === namespaces.bpmn
        ) {
          pending.push({
            element,
            key: tag.localName,
            id: tag.textContent?.trim() ?? "",
            many: false,
          });
          continue;
        }
        if (
          ["text", "script"].includes(tag.localName) &&
          tag.namespaceURI === namespaces.bpmn
        ) {
          element[tag.localName] = tag.textContent ?? "";
          continue;
        }
        const value = read(tag, depth + 1),
          key = childKey(element, tag.localName);
        if (manyKeys.has(key)) ((element[key] ??= []) as Element[]).push(value);
        else if (element[key] === undefined) element[key] = value;
        // A repeated child the editor does not read singly becomes a list.
        else
          element[key] = [
            ...(Array.isArray(element[key])
              ? (element[key] as Element[])
              : [element[key] as Element]),
            value,
          ];
      }
      if (type === "bpmn:Documentation") element.text = xml.textContent ?? "";
      if (type === "bpmn:FormalExpression")
        element.body = xml.textContent ?? "";
      return element;
    };
    const rootElement = read(
      dom.documentElement as unknown as globalThis.Element,
      0,
    );
    if (rootElement.$type !== "bpmn:Definitions")
      throw new ModelingError(
        "bpmn.expected-definitions-root",
        "Racine BPMN definitions attendue",
      );
    for (const ref of pending) {
      const target = ids.get(ref.id);
      if (!target) {
        // Points outside this file (an imported definition): left unresolved.
        warnings.push(
          diagnostic(
            "bpmn.references-to-definitions-outside-file-ignored",
            "Références vers des définitions extérieures au fichier ignorées.",
          ),
        );
        continue;
      }
      if (ref.many) ((ref.element[ref.key] ??= []) as Element[]).push(target);
      else ref.element[ref.key] = target;
    }
    return {
      rootElement,
      warnings: uniqueDiagnostics(warnings),
    };
  }
  async toXML(
    root: Element,
    _options?: { format?: boolean },
  ): Promise<{ xml: string }> {
    const dom = new DOMImplementation().createDocument(null, "", null);
    const append = (
      element: Element,
      key?: string,
    ): ReturnType<typeof dom.createElementNS> => {
      const [prefix, type] = element.$type.split(":");
      if (!prefix || !type || !namespaces[prefix])
        throw new ModelingError("bpmn.unknown-type", "Type BPMN inconnu");
      const wrapped = key && wrapperTypes[key];
      const local =
        key === "waypoint"
          ? "waypoint"
          : wrapped && !["plane", "bounds"].includes(key!)
            ? key!
            : prefix === "bpmn"
              ? lower(type)
              : type;
      const xmlPrefix = key === "waypoint" ? "di" : prefix;
      const node = dom.createElementNS(
        namespaces[xmlPrefix]!,
        `${xmlPrefix}:${local}`,
      );
      if (element.$type === "bpmn:FormalExpression")
        node.setAttributeNS(
          namespaces.xsi!,
          "xsi:type",
          "bpmn:tFormalExpression",
        );
      const entries = Object.entries(element).sort(
        ([a], [b]) => rank(a) - rank(b),
      );
      for (const [k, v] of entries) {
        if (k.startsWith("$") || v === undefined || v === null) continue;
        if (
          associationTypes.has(element.$type) &&
          (k === "sourceRef" || k === "targetRef")
        ) {
          const child = dom.createElementNS(namespaces.bpmn!, `bpmn:${k}`);
          child.appendChild(dom.createTextNode((v as Element).id));
          node.appendChild(child);
          continue;
        }
        if (referenceAttributes.has(k)) {
          node.setAttribute(k, (v as Element).id);
          continue;
        }
        if (referenceChildren.has(k)) {
          for (const ref of v as Element[]) {
            const child = dom.createElementNS(namespaces.bpmn!, `bpmn:${k}`);
            child.appendChild(dom.createTextNode(ref.id));
            node.appendChild(child);
          }
          continue;
        }
        if (
          k === "body" ||
          (k === "text" && element.$type === "bpmn:Documentation")
        ) {
          node.appendChild(dom.createTextNode(String(v)));
          continue;
        }
        if (k === "text" || k === "script") {
          const child = dom.createElementNS(namespaces.bpmn!, `bpmn:${k}`);
          child.appendChild(dom.createTextNode(String(v)));
          node.appendChild(child);
          continue;
        }
        if (typeof v !== "object") {
          node.setAttribute(k, String(v));
          continue;
        }
        for (const child of Array.isArray(v) ? v : [v])
          node.appendChild(append(child as Element, k));
      }
      const colors = element.$colors as DiagramColors | undefined;
      for (const [role, name] of [
        ["fill", "background-color"],
        ["stroke", "border-color"],
        ["text", "color"],
      ] as const) {
        const color = colors?.[role];
        if (!color) continue;
        node.setAttributeNS(colorNamespace, `color:${name}`, color);
        colored = true;
      }
      return node;
    };
    let colored = false;
    const top = append(root);
    if (colored)
      top.setAttributeNS(
        "http://www.w3.org/2000/xmlns/",
        "xmlns:color",
        colorNamespace,
      );
    for (const [prefix, uri] of Object.entries(namespaces))
      top.setAttributeNS(
        "http://www.w3.org/2000/xmlns/",
        `xmlns:${prefix}`,
        uri,
      );
    dom.appendChild(top);
    return {
      xml:
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        new XMLSerializer().serializeToString(dom),
    };
  }
}
