/**
 * The element shape the layout reads. Upstream it comes from bpmn-moddle; here
 * the Scalengi BPMN reader provides objects of the same shape.
 */
export type ModdleElement<T extends object = object> = T & {
  $attrs?: {
    processRef?: string;
  };
  $instanceOf(type: string): boolean;
  $parent?: ModdleElement;
  $type: string;
};

export interface ModdleTypeMap {
  [type: string]: ModdleElement;
}

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
