import type { BpmnModelElement } from "@scalengi/modeling-bpmn";

/**
 * The BPMN type hierarchy the layout asks about. bpmn-moddle answers
 * `$instanceOf` from the full metamodel; this table covers the types the
 * Scalengi encoder writes and the abstract types the layout tests.
 */
const supertypes: Record<string, readonly string[]> = {
  "bpmn:FlowNode": ["bpmn:FlowElement"],
  "bpmn:Activity": ["bpmn:FlowNode"],
  "bpmn:Event": ["bpmn:FlowNode", "bpmn:InteractionNode"],
  "bpmn:CatchEvent": ["bpmn:Event"],
  "bpmn:ThrowEvent": ["bpmn:Event"],
  "bpmn:StartEvent": ["bpmn:CatchEvent"],
  "bpmn:IntermediateCatchEvent": ["bpmn:CatchEvent"],
  "bpmn:BoundaryEvent": ["bpmn:CatchEvent"],
  "bpmn:EndEvent": ["bpmn:ThrowEvent"],
  "bpmn:IntermediateThrowEvent": ["bpmn:ThrowEvent"],
  "bpmn:Gateway": ["bpmn:FlowNode"],
  "bpmn:Task": ["bpmn:Activity", "bpmn:InteractionNode"],
  "bpmn:SubProcess": ["bpmn:Activity", "bpmn:FlowElementsContainer"],
  "bpmn:AdHocSubProcess": ["bpmn:SubProcess"],
  "bpmn:Transaction": ["bpmn:SubProcess"],
  "bpmn:CallActivity": ["bpmn:Activity"],
  "bpmn:SequenceFlow": ["bpmn:FlowElement"],
  "bpmn:DataObject": ["bpmn:FlowElement"],
  "bpmn:DataObjectReference": ["bpmn:FlowElement"],
  "bpmn:DataStoreReference": ["bpmn:FlowElement"],
  "bpmn:DataAssociation": [],
  "bpmn:DataInputAssociation": ["bpmn:DataAssociation"],
  "bpmn:DataOutputAssociation": ["bpmn:DataAssociation"],
  "bpmn:Artifact": [],
  "bpmn:TextAnnotation": ["bpmn:Artifact"],
  "bpmn:Group": ["bpmn:Artifact"],
  "bpmn:Association": ["bpmn:Artifact"],
  "bpmn:Process": ["bpmn:RootElement", "bpmn:FlowElementsContainer"],
  "bpmn:Collaboration": ["bpmn:RootElement"],
  "bpmn:Category": ["bpmn:RootElement"],
  "bpmn:Participant": ["bpmn:InteractionNode"],
  "bpmn:MessageFlow": [],
  "bpmn:Lane": [],
  "bpmn:LaneSet": [],
  "bpmn:EventDefinition": ["bpmn:RootElement"],
};

function parentsOf(type: string): readonly string[] {
  if (supertypes[type]) return supertypes[type];
  if (type.startsWith("bpmn:") && type.endsWith("Task") && type !== "bpmn:Task")
    return ["bpmn:Task"];
  if (type.startsWith("bpmn:") && type.endsWith("Gateway"))
    return ["bpmn:Gateway"];
  if (type.startsWith("bpmn:") && type.endsWith("EventDefinition"))
    return ["bpmn:EventDefinition"];
  return [];
}

export function instanceOf(type: string, wanted: string): boolean {
  if (type === wanted) return true;
  if (wanted === "bpmn:BaseElement") return type.startsWith("bpmn:");
  return parentsOf(type).some((parent) => instanceOf(parent, wanted));
}

/** Keys that hold owned child elements; every other object is a reference. */
const owned = new Set([
  "rootElements",
  "flowElements",
  "artifacts",
  "participants",
  "messageFlows",
  "laneSets",
  "lanes",
  "childLaneSet",
  "eventDefinitions",
  "dataInputAssociation",
  "dataOutputAssociation",
  "property",
  "loopCharacteristics",
  "documentation",
  "categoryValue",
  "diagrams",
  "plane",
  "planeElement",
  "bounds",
  "waypoint",
  "label",
]);

/** XML element names whose moddle property is plural. */
const plurals = [
  ["dataInputAssociation", "dataInputAssociations"],
  ["dataOutputAssociation", "dataOutputAssociations"],
] as const;

const hidden = (target: object, key: string, value: unknown) =>
  Object.defineProperty(target, key, {
    value,
    enumerable: false,
    configurable: true,
    writable: true,
  });

/**
 * Gives a model element the moddle members the layout reads: `$instanceOf`
 * and `$parent`, kept out of enumeration so the XML writer never sees them.
 */
export function adopt<T extends object>(element: T & { $type: string }): T {
  if (!Object.prototype.hasOwnProperty.call(element, "$instanceOf"))
    hidden(element, "$instanceOf", (wanted: string) =>
      instanceOf(element.$type, wanted),
    );
  return element;
}

/** Adopts a whole model tree and links each owned child to its parent. */
export function adoptTree(root: BpmnModelElement): void {
  const seen = new Set<object>();
  const visit = (element: BpmnModelElement, parent?: BpmnModelElement) => {
    if (seen.has(element)) return;
    seen.add(element);
    adopt(element);
    if (parent) hidden(element, "$parent", parent);
    // The XML model names these collections as the schema's elements; the
    // layout reads them under their moddle names.
    for (const [xml, moddle] of plurals)
      if (Array.isArray(element[xml])) hidden(element, moddle, element[xml]);
    for (const key of Object.keys(element)) {
      if (!owned.has(key)) continue;
      const value = element[key];
      const children = Array.isArray(value) ? value : [value];
      for (const child of children)
        if (child && typeof child === "object" && "$type" in child)
          visit(child as BpmnModelElement, element);
    }
  };
  visit(root);
}
