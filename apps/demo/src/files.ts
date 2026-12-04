import {
  importDocument,
  MAX_DOCUMENT_BYTES,
  type CodecResult,
  type DiagramDocument,
} from "@scalengi/modeling-core";
import { registry } from "./document";
import { bpmnCodec } from "@scalengi/modeling-bpmn";
import { diagramXmlCodec } from "@scalengi/modeling-diagram-xml";

// Load both supported converters with the application: file exchange keeps
// working when the connection is cut after the initial page load.
export const fileCodecs = { bpmn: bpmnCodec, "diagram-xml": diagramXmlCodec };

// Recognise a BPMN file by its namespace declaration, not by a URL anywhere in
// the text. The converter validates the whole file afterwards.
const BPMN_NAMESPACE =
  /\bxmlns(?::[\w.-]+)?\s*=\s*["']http:\/\/www\.omg\.org\/spec\/BPMN\/20100524\/MODEL["']/;

export async function importFile(
  file: File,
): Promise<CodecResult<DiagramDocument>> {
  if (file.size > MAX_DOCUMENT_BYTES)
    throw new Error("Ce fichier dépasse la limite de 5 Mo.");
  const source = await file.text();
  const head = source.slice(0, 4000);
  if (/^\s*[{[]/.test(head))
    return { value: importDocument(source, registry), warnings: [] };
  if (BPMN_NAMESPACE.test(head)) {
    return bpmnCodec.decode!(source, registry);
  }
  if (/<mxfile|<mxGraphModel/.test(head)) {
    return diagramXmlCodec.decode!(source, registry);
  }
  throw new Error(
    "Format non reconnu dans cet aperçu. Utilisez JSON natif, BPMN ou XML de diagramme simple. Les autres bibliothèques sont disponibles dans Scalengi.",
  );
}

export function download(url: string, title: string, extension: string) {
  const link = window.document.createElement("a");
  const name = title
    .trim()
    .replace(/[^a-z0-9_-]+/gi, "-")
    .slice(0, 120);
  link.href = url;
  link.download = `${name || "diagramme"}.${extension}`;
  link.click();
}
