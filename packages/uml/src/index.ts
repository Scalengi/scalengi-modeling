import type { DiagramCodec } from "@scalengi/modeling-core";
import { decodeXmi } from "./decode.js";
import { encodeXmi } from "./encode.js";

export {
  XMI_NS,
  UML_NS,
  UMLDI_NS,
  DC_NS,
  DI_NS,
  PRIMITIVE_TYPES,
} from "./xml.js";
export { umlPrimitiveTypes } from "./encode.js";

/**
 * OMG XMI 2.5.1 for UML 2.5.1 class diagrams, with the UML DI diagram
 * (Diagram Definition 1.1). Reads XMI 2.x and UML 2.x files, including the
 * Eclipse UML2 serialisation; see docs/adr/0020-uml-diagramme-de-classes-et-xmi.md for the scope.
 */
export const umlXmiCodec: DiagramCodec = {
  id: "uml-xmi",
  title: "UML 2.5.1 XMI",
  extensions: ["xmi", "uml"],
  mimeType: "application/vnd.xmi+xml",
  carries: (node) => node.shapeId.startsWith("uml:"),
  decode: async (source, registry) => decodeXmi(source, registry),
  encode: async (document, registry) => encodeXmi(document, registry),
};
