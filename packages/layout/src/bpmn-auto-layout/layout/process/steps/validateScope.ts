import type { ModdleElement } from "../../../moddle.js";

import type {
  BpmnElement,
  LayoutRecord,
  ProcessLayoutContext,
} from "../../Types.js";
import type {
  BpmnBoundaryEvent,
  BpmnSequenceFlow,
} from "../../../moddle-types/bpmn.js";

type SequenceFlow = ModdleElement<BpmnSequenceFlow>;
type BoundaryEvent = ModdleElement<BpmnBoundaryEvent>;
type BoundaryRecord = LayoutRecord & { element: BoundaryEvent };
type RecordsByElement = Map<BpmnElement, LayoutRecord>;
function isBoundaryRecord(record: LayoutRecord): record is BoundaryRecord {
  return record.isBoundary && is(record.element, "bpmn:BoundaryEvent");
}

import { is } from "../../../di/DiUtil.js";
import { LayoutError } from "../../../LayoutError.js";

function getRequired<Value>(value: Value | undefined): Value {
  if (value === undefined) {
    throw new Error("Expected scope validation value");
  }

  return value;
}

export function validateScope(
  context: ProcessLayoutContext,
): ProcessLayoutContext {
  const { scope } = context;
  const { sequenceFlows } = context.elements;
  const { records, recordsByElement } = context.placement;

  validateSequenceFlows(
    sequenceFlows.filter((flow): flow is SequenceFlow =>
      is(flow, "bpmn:SequenceFlow"),
    ),
    recordsByElement,
    scope,
  );
  validateBoundaryEvents(records, recordsByElement, scope);

  return context;
}

function validateSequenceFlows(
  flows: SequenceFlow[],
  recordsByElement: RecordsByElement,
  scope: BpmnElement,
): void {
  for (const flow of flows) {
    const source = flow.sourceRef;
    const target = flow.targetRef;

    if (
      source &&
      target &&
      (source.$parent !== scope || target.$parent !== scope)
    ) {
      throw new LayoutError(
        "CROSS_SCOPE_SEQUENCE_FLOW",
        flow.id,
        "A sequence flow cannot cross a containment scope.",
        [source.id, target.id].filter(
          (id): id is string => typeof id === "string",
        ),
      );
    }

    if (
      !source ||
      !target ||
      !recordsByElement.has(source) ||
      !recordsByElement.has(target)
    ) {
      throw new LayoutError(
        "INVALID_SEQUENCE_FLOW_ENDPOINT",
        flow.id,
        "A sequence flow must reference source and target flow nodes in its scope.",
      );
    }
  }
}

function validateBoundaryEvents(
  records: LayoutRecord[],
  recordsByElement: RecordsByElement,
  scope: BpmnElement,
): void {
  for (const record of records.filter(isBoundaryRecord)) {
    const host = record.element.attachedToRef;

    if (!host || !recordsByElement.has(host) || host.$parent !== scope) {
      throw new LayoutError(
        "INVALID_BOUNDARY_HOST",
        record.element.id,
        "A boundary event must attach to an activity in the same scope.",
        host?.id ? [host.id] : [],
      );
    }
  }
}
