import { canLayoutDiagram, layoutDiagram } from "./engine.js";
export {
  layoutDiagram,
  canLayoutDiagram,
  type LayoutDirection,
  type LayoutOptions,
  type LayoutResult,
} from "./engine.js";
/**
 * The engine of the BPMN library, for the editor's `autoLayout` prop
 * (`{ bpmn: bpmnAutoLayout }`): lays out pools, lanes and sub-processes left
 * to right or top to bottom.
 */
export const bpmnAutoLayout = {
  canLayout: canLayoutDiagram,
  layout: layoutDiagram,
};
