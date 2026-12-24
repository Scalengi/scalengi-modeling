import {
  addNode,
  connectElements,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import {
  basicLibrary,
  bpmnLibrary,
  flowchartLibrary,
} from "@scalengi/modeling-libraries";

export const registry = createRegistryFromLibraries([
  basicLibrary,
  bpmnLibrary,
  flowchartLibrary,
]);

/** Sample content in the starting language; it is document text, never re-translated. */
const samples = {
  fr: [
    "Mon premier processus",
    "Besoin reçu",
    "Comprendre le besoin",
    "Préparer la réponse",
    "Réponse envoyée",
  ],
  en: [
    "My first process",
    "Request received",
    "Understand the request",
    "Prepare the answer",
    "Answer sent",
  ],
  es: [
    "Mi primer proceso",
    "Solicitud recibida",
    "Entender la solicitud",
    "Preparar la respuesta",
    "Respuesta enviada",
  ],
  de: [
    "Mein erster Prozess",
    "Anfrage eingegangen",
    "Anfrage verstehen",
    "Antwort vorbereiten",
    "Antwort gesendet",
  ],
} as const;

export function exampleDocument(locale: keyof typeof samples = "fr") {
  const [title, ...labels] = samples[locale];
  let document = createDocument(title);
  for (const [index, [shape, x, y]] of (
    [
      ["bpmn:start-event", 100, 160],
      ["bpmn:task", 260, 148],
      ["bpmn:task", 520, 148],
      ["bpmn:end-event", 800, 160],
    ] as const
  ).entries())
    document = addNode(document, registry, shape, { x, y }, labels[index]);
  for (let index = 1; index < document.nodes.length; index++)
    document = connectElements(document, {
      sourceNodeId: document.nodes[index - 1]!.id,
      targetNodeId: document.nodes[index]!.id,
      kind: "default",
    });
  return document;
}
